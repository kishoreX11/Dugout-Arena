import { db } from './db'
import { toFranchiseDTO, toPlayerDTO } from './serialize'
import type {
  AuctionSummaryAnalyticsDTO,
  FranchiseDTO,
  FranchiseStandingDTO,
  PlayerAuctionOutcomeDTO,
  PlayerRole,
  RoomStatus,
} from '@shared/types'
import { squadRoleCounts } from '@shared/rules'

export interface FullRoomResultsData {
  room: {
    id: string
    code: string
    name: string
    format: string
    isPublic: boolean
    status: RoomStatus
    createdAt: Date
    completedAt: Date | null
    purse: number
    minSquad: number
    maxSquad: number
    maxOverseas: number
    poolSize: number
  }
  standings: FranchiseStandingDTO[]
  analytics: AuctionSummaryAnalyticsDTO
  playerOutcomes: PlayerAuctionOutcomeDTO[]
  topPurchases: PlayerAuctionOutcomeDTO[]
  hasCompleted: boolean
}

export async function generateRoomResults(roomCode: string): Promise<FullRoomResultsData | null> {
  const code = roomCode.toUpperCase().trim()
  const room = await db.room.findUnique({
    where: { code },
    include: {
      ruleProfile: true,
      participants: true,
      lots: {
        orderBy: { seq: 'asc' },
        include: { bids: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } },
      },
      squadEntries: true,
      retentions: true,
    },
  })

  if (!room) return null

  // 1. Load room franchises in configured order
  let franchiseIds: string[] = []
  try {
    const parsed = JSON.parse(room.franchiseIdsJson) as unknown
    if (Array.isArray(parsed)) franchiseIds = parsed.filter((v): v is string => typeof v === 'string')
  } catch {
    franchiseIds = []
  }
  const franchiseRows = franchiseIds.length
    ? await db.franchise.findMany({ where: { id: { in: franchiseIds } } })
    : []
  const byId = new Map(franchiseRows.map((f) => [f.id, toFranchiseDTO(f)]))
  const franchises = franchiseIds.map((id) => byId.get(id)).filter((f): f is FranchiseDTO => !!f)

  // 2. Load all relevant players (from lots + squads + pool)
  let poolIds: string[] = []
  try {
    const parsed = JSON.parse(room.poolJson ?? '[]') as unknown
    if (Array.isArray(parsed)) poolIds = parsed.filter((v): v is string => typeof v === 'string')
  } catch {
    poolIds = []
  }

  const playerIds = new Set<string>([
    ...poolIds,
    ...room.lots.map((l) => l.playerId),
    ...room.squadEntries.map((e) => e.playerId),
    ...room.retentions.map((r) => r.playerId),
  ])

  const playerRows = playerIds.size
    ? await db.player.findMany({ where: { id: { in: [...playerIds] } } })
    : []
  const playersById = new Map(playerRows.map((p) => [p.id, toPlayerDTO(p)]))

  // 3. Squad & Purse reconciliation per franchise
  const purse = room.ruleProfile.purse
  const minSquad = room.ruleProfile.minSquad
  const maxSquad = room.ruleProfile.maxSquad
  const maxOverseas = room.ruleProfile.maxOverseas

  const standings: FranchiseStandingDTO[] = franchises.map((franchise) => {
    const squadRows = room.squadEntries.filter((e) => e.franchiseId === franchise.id)
    const retentionRows = squadRows.filter(
      (e) => (e.acquisitionType ?? (e.lotId ? 'AUCTION' : 'RETAINED')) === 'RETAINED'
    )
    const auctionRows = squadRows.filter(
      (e) => (e.acquisitionType ?? (e.lotId ? 'AUCTION' : 'RETAINED')) === 'AUCTION'
    )

    const retentionSpent = retentionRows.reduce((sum, r) => sum + r.price, 0)
    const auctionSpent = auctionRows.reduce((sum, r) => sum + r.price, 0)
    const totalSpent = retentionSpent + auctionSpent
    const remainingPurse = Math.max(0, purse - totalSpent)

    const squadPlayers = squadRows
      .map((r) => playersById.get(r.playerId))
      .filter((p): p is NonNullable<typeof p> => !!p)

    const overseasCount = squadPlayers.filter((p) => p.isOverseas).length
    const indianCount = squadPlayers.filter((p) => !p.isOverseas).length
    const roles = squadRoleCounts(squadPlayers.map((p) => p.role))

    // Highest auction purchase
    let highestPurchase: FranchiseStandingDTO['highestPurchase'] = null
    if (auctionRows.length > 0) {
      const topBuy = [...auctionRows].sort((a, b) => b.price - a.price)[0]
      const p = playersById.get(topBuy.playerId)
      if (p) {
        highestPurchase = {
          playerName: p.name,
          price: topBuy.price,
          role: p.role,
        }
      }
    }

    const avgAuctionPrice =
      auctionRows.length > 0 ? Math.round(auctionSpent / auctionRows.length) : 0

    return {
      franchise,
      squadSize: squadRows.length,
      minSquadRequired: minSquad,
      maxSquadAllowed: maxSquad,
      minSquadSatisfied: squadRows.length >= minSquad,
      maxSquadRespected: squadRows.length <= maxSquad,
      retainedCount: retentionRows.length,
      auctionCount: auctionRows.length,
      initialPurse: purse,
      retentionSpent,
      auctionSpent,
      totalSpent,
      remainingPurse,
      overseasCount,
      maxOverseasAllowed: maxOverseas,
      overseasLimitRespected: overseasCount <= maxOverseas,
      indianCount,
      roleCounts: roles,
      highestPurchase,
      averageAuctionPrice: avgAuctionPrice,
    }
  })

  // 4. Player-wise Auction Outcomes (SOLD, UNSOLD, RETAINED)
  const lotByPlayerId = new Map(room.lots.map((l) => [l.playerId, l]))
  const retentionByPlayerId = new Map(room.retentions.map((r) => [r.playerId, r]))
  const squadByPlayerId = new Map(room.squadEntries.map((s) => [s.playerId, s]))

  const playerOutcomes: PlayerAuctionOutcomeDTO[] = []

  // Track processed players to prevent duplicates
  const processedPlayerIds = new Set<string>()

  // A. Retained players
  for (const ret of room.retentions) {
    const p = playersById.get(ret.playerId)
    if (!p) continue
    processedPlayerIds.add(ret.playerId)
    const f = byId.get(ret.franchiseId) ?? null
    playerOutcomes.push({
      playerId: p.id,
      playerName: p.name,
      role: p.role,
      nationality: p.nationality,
      isOverseas: !!p.isOverseas,
      isCapped: p.isCapped ?? true,
      status: 'RETAINED',
      franchise: f,
      price: ret.price,
      basePrice: p.basePrice,
      acquisitionType: 'RETAINED',
      seq: null,
    })
  }

  // B. Lots under the hammer (SOLD and UNSOLD)
  for (const lot of room.lots) {
    if (processedPlayerIds.has(lot.playerId)) continue
    const p = playersById.get(lot.playerId)
    if (!p) continue
    processedPlayerIds.add(lot.playerId)

    const isSold = lot.status === 'SOLD' && lot.soldPrice !== null
    const f = lot.soldToFranchiseId ? byId.get(lot.soldToFranchiseId) ?? null : null

    playerOutcomes.push({
      playerId: p.id,
      playerName: p.name,
      role: p.role,
      nationality: p.nationality,
      isOverseas: !!p.isOverseas,
      isCapped: p.isCapped ?? true,
      status: isSold ? 'SOLD' : 'UNSOLD',
      franchise: isSold ? f : null,
      price: isSold ? lot.soldPrice : null,
      basePrice: p.basePrice,
      acquisitionType: isSold ? 'AUCTION' : null,
      seq: lot.seq,
    })
  }

  // C. Any remaining pool players not yet under the hammer (if auction ended early or paused)
  for (const pid of poolIds) {
    if (processedPlayerIds.has(pid)) continue
    const p = playersById.get(pid)
    if (!p) continue
    processedPlayerIds.add(pid)
    playerOutcomes.push({
      playerId: p.id,
      playerName: p.name,
      role: p.role,
      nationality: p.nationality,
      isOverseas: !!p.isOverseas,
      isCapped: p.isCapped ?? true,
      status: 'UNSOLD',
      franchise: null,
      price: null,
      basePrice: p.basePrice,
      acquisitionType: null,
      seq: null,
    })
  }

  // 5. Aggregate Analytics
  const soldOutcomes = playerOutcomes.filter((o) => o.status === 'SOLD' && o.price !== null)
  const unsoldOutcomes = playerOutcomes.filter((o) => o.status === 'UNSOLD')
  const retainedOutcomes = playerOutcomes.filter((o) => o.status === 'RETAINED')

  const totalAuctionSpent = soldOutcomes.reduce((sum, o) => sum + (o.price ?? 0), 0)
  const totalRetentionSpent = retainedOutcomes.reduce((sum, o) => sum + (o.price ?? 0), 0)
  const totalCommittedExpenditure = totalAuctionSpent + totalRetentionSpent

  const avgWinningBid =
    soldOutcomes.length > 0 ? Math.round(totalAuctionSpent / soldOutcomes.length) : 0

  const sortedSoldByPrice = [...soldOutcomes].sort((a, b) => (b.price ?? 0) - (a.price ?? 0))
  const highestWinningBid = sortedSoldByPrice[0]
    ? {
        playerName: sortedSoldByPrice[0].playerName,
        price: sortedSoldByPrice[0].price ?? 0,
        role: sortedSoldByPrice[0].role,
        franchiseName: sortedSoldByPrice[0].franchise?.name ?? 'Unknown',
      }
    : null

  const lowestWinningBid = sortedSoldByPrice[sortedSoldByPrice.length - 1]
    ? {
        playerName: sortedSoldByPrice[sortedSoldByPrice.length - 1].playerName,
        price: sortedSoldByPrice[sortedSoldByPrice.length - 1].price ?? 0,
        role: sortedSoldByPrice[sortedSoldByPrice.length - 1].role,
        franchiseName: sortedSoldByPrice[sortedSoldByPrice.length - 1].franchise?.name ?? 'Unknown',
      }
    : null

  const overseasSold = soldOutcomes.filter((o) => o.isOverseas).length
  const indianSold = soldOutcomes.filter((o) => !o.isOverseas).length

  const roleSales: Record<PlayerRole, { count: number; spend: number }> = {
    BATTER: { count: 0, spend: 0 },
    BOWLER: { count: 0, spend: 0 },
    ALL_ROUNDER: { count: 0, spend: 0 },
    WICKETKEEPER: { count: 0, spend: 0 },
  }
  for (const o of soldOutcomes) {
    if (o.role in roleSales) {
      roleSales[o.role].count++
      roleSales[o.role].spend += o.price ?? 0
    }
  }

  // Set-wise sales distribution if sets exist
  const setRows = await db.playerSet.findMany({ orderBy: { order: 'asc' } })
  const setSales = setRows.map((s) => {
    const setLotPlayerIds = new Set(
      playerRows.filter((p) => p.playerSetId === s.id).map((p) => p.id)
    )
    const soldInSet = soldOutcomes.filter((o) => setLotPlayerIds.has(o.playerId))
    const spendInSet = soldInSet.reduce((sum, o) => sum + (o.price ?? 0), 0)
    return {
      setId: s.id,
      setName: s.name,
      order: s.order,
      soldCount: soldInSet.length,
      totalSpend: spendInSet,
    }
  })

  const analytics: AuctionSummaryAnalyticsDTO = {
    totalFranchises: franchises.length,
    totalPoolPlayers: playerOutcomes.length,
    totalSold: soldOutcomes.length,
    totalUnsold: unsoldOutcomes.length,
    totalRetained: retainedOutcomes.length,
    totalAuctionExpenditure: totalAuctionSpent,
    totalRetentionExpenditure: totalRetentionSpent,
    totalCommittedExpenditure,
    averageWinningBid: avgWinningBid,
    highestWinningBid,
    lowestWinningBid,
    overseasSold,
    indianSold,
    roleSales,
    setSales,
  }

  return {
    room: {
      id: room.id,
      code: room.code,
      name: room.name,
      format: room.format,
      isPublic: room.isPublic,
      status: room.status as RoomStatus,
      createdAt: room.createdAt,
      completedAt: room.completedAt,
      purse,
      minSquad,
      maxSquad,
      maxOverseas,
      poolSize: room.poolSize,
    },
    standings,
    analytics,
    playerOutcomes,
    topPurchases: sortedSoldByPrice.slice(0, 10),
    hasCompleted: room.status === 'COMPLETED',
  }
}
