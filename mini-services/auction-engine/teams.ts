/**
 * Dugout Arena engine — team state computation (purses, squads, overseas counts,
 * role distribution, retention/auction expenditure breakdowns, canCompete).
 * Pure DB reads + pure math so both the bid critical path and
 * the snapshot builder share one authoritative implementation.
 */
import type { SquadEntry } from '@prisma/client'
import { db } from './db'
import type { FranchiseDTO, PlayerDTO, PlayerRole, RuleProfileDTO, SquadEntryDTO, TeamStateDTO } from '../../shared/types'

/**
 * Can this team still take part? Squad space + a remaining player they are
 * eligible for (overseas cap respected) that their purse can cover.
 */
export function teamCanCompete(
  rule: RuleProfileDTO,
  squadCount: number,
  overseasCount: number,
  purseRemaining: number,
  remainingPlayers: PlayerDTO[],
): boolean {
  if (squadCount >= rule.maxSquad) return false
  for (const p of remainingPlayers) {
    if (p.isOverseas && overseasCount >= rule.maxOverseas) continue
    if (p.basePrice <= purseRemaining) return true
  }
  return false
}

export function teamStatesFromRows(
  rows: SquadEntry[],
  franchises: FranchiseDTO[],
  rule: RuleProfileDTO,
  poolPlayers: Map<string, PlayerDTO>,
  remainingPlayers: PlayerDTO[],
  started: boolean,
): TeamStateDTO[] {
  const byFranchise = new Map<string, SquadEntry[]>()
  for (const r of rows) {
    const arr = byFranchise.get(r.franchiseId)
    if (arr) arr.push(r)
    else byFranchise.set(r.franchiseId, [r])
  }

  return franchises.map((f) => {
    const squadRows = byFranchise.get(f.id) ?? []
    const squad: SquadEntryDTO[] = squadRows.map((r) => {
      const p = poolPlayers.get(r.playerId)
      const acq: 'AUCTION' | 'RETAINED' = (r as any).acquisitionType ?? (r.lotId ? 'AUCTION' : 'RETAINED')
      return {
        id: r.id,
        playerId: r.playerId,
        lotId: r.lotId,
        price: r.price,
        acquisitionType: acq,
        playerName: p?.name,
        role: p?.role,
        nationality: p?.nationality,
        isOverseas: p?.isOverseas,
        isCapped: p?.isCapped,
      }
    })

    const retentionRows = squad.filter((s) => s.acquisitionType === 'RETAINED')
    const auctionRows = squad.filter((s) => s.acquisitionType === 'AUCTION')

    const retentionSpent = retentionRows.reduce((sum, r) => sum + r.price, 0)
    const auctionSpent = auctionRows.reduce((sum, r) => sum + r.price, 0)
    const spent = retentionSpent + auctionSpent
    const purseRemaining = Math.max(0, rule.purse - spent)

    const squadSize = squadRows.length
    const slotsRemaining = Math.max(0, rule.maxSquad - squadSize)

    const overseasCount = squadRows.filter((r) => poolPlayers.get(r.playerId)?.isOverseas === true).length
    const overseasSlotsRemaining = Math.max(0, rule.maxOverseas - overseasCount)

    const roleCounts: Record<PlayerRole, number> = {
      BATTER: 0,
      BOWLER: 0,
      ALL_ROUNDER: 0,
      WICKETKEEPER: 0,
    }
    for (const r of squadRows) {
      const p = poolPlayers.get(r.playerId)
      if (p && p.role && p.role in roleCounts) {
        roleCounts[p.role]++
      }
    }

    const canCompete = started
      ? teamCanCompete(rule, squadRows.length, overseasCount, purseRemaining, remainingPlayers)
      : true // pre-start: nobody has spent anything, everyone can compete

    return {
      franchiseId: f.id,
      initialPurse: rule.purse,
      retentionSpent,
      auctionSpent,
      spent,
      purseRemaining,
      squad,
      squadSize,
      maxSquad: rule.maxSquad,
      minSquad: rule.minSquad,
      slotsRemaining,
      overseasCount,
      maxOverseas: rule.maxOverseas,
      overseasSlotsRemaining,
      roleCounts,
      canCompete,
    }
  })
}

export interface TeamStateArgs {
  roomId: string
  franchises: FranchiseDTO[]
  rule: RuleProfileDTO
  poolPlayers?: Map<string, PlayerDTO>
  remainingPlayers?: PlayerDTO[]
  started: boolean
}

export async function computeTeamStates(args: TeamStateArgs): Promise<TeamStateDTO[]> {
  const poolPlayers = args.poolPlayers ?? new Map<string, PlayerDTO>()
  const rows = await db.squadEntry.findMany({ where: { roomId: args.roomId }, orderBy: { createdAt: 'asc' } })
  // Ensure player details for all squad members (including retained players) are populated in poolPlayers
  const missingPlayerIds = rows.filter((r) => !poolPlayers.has(r.playerId)).map((r) => r.playerId)
  if (missingPlayerIds.length > 0) {
    const extraPlayers = await db.player.findMany({ where: { id: { in: missingPlayerIds } } })
    for (const p of extraPlayers) {
      poolPlayers.set(p.id, {
        id: p.id,
        key: p.key,
        name: p.name,
        shortName: p.shortName,
        role: p.role as any,
        secondaryRole: p.secondaryRole,
        nationality: p.nationality,
        isOverseas: p.isOverseas,
        isCapped: p.isCapped,
        battingStyle: p.battingStyle,
        bowlingStyle: p.bowlingStyle,
        basePrice: p.basePrice,
        rating: p.rating,
        isMarquee: p.isMarquee,
        isAuctionEligible: p.isAuctionEligible,
        stats: null,
      })
    }
  }
  return teamStatesFromRows(rows, args.franchises, args.rule, poolPlayers, args.remainingPlayers ?? [], args.started)
}
