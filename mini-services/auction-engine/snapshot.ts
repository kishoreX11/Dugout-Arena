/**
 * Dugout Arena engine — snapshot builder for `room:state`.
 *
 * A snapshot is assembled once per broadcast (room, participants, lots,
 * squads, pool, teams, chat, events, runtime) and personalised per socket
 * (myParticipantId / myFranchiseId) so every viewer gets an accurate view
 * of their own seat while sharing all the heavy data.
 */
import type { AuctionLot, ChatMessage, Participant, Room, RoomEvent, RuleProfile } from '@prisma/client'
import { db } from './db'
import { toPlayerSetDTO, toRuleProfileDTO } from './serialize'
import { getCachedFranchises, getCachedPlayersMap } from './catalog-cache'
import { runtimes, runtimeDTO } from './state'
import { teamStatesFromRows } from './teams'
import { ctx, isParticipantReady } from './context'
import { presenceOf } from './presence'
import { nextBidAmount as computeNextBid } from '../../shared/rules'
import type {
  AuctionFormat,
  AuctionPhase,
  ChatMessageDTO,
  CurrentBidDTO,
  FranchiseDTO,
  LotBidDTO,
  LotDTO,
  LotStatus,
  ParticipantDTO,
  ParticipantRole,
  PlayerDTO,
  PlayerSetDTO,
  RetentionRecordDTO,
  RoomEventDTO,
  RoomSnapshotDTO,
  RoomStatus,
  RuntimeDTO,
  RuleProfileDTO,
} from '../../shared/types'

function parseIds(json: string | null): string[] {
  try {
    const v = JSON.parse(json ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function participantDTO(p: Participant): ParticipantDTO {
  return {
    id: p.id,
    displayName: p.displayName,
    role: p.role as ParticipantRole,
    franchiseId: p.franchiseId,
    isActive: p.isActive,
    isReady: isParticipantReady(p.roomId, p.id),
  }
}

export async function participantsDTO(roomId: string): Promise<ParticipantDTO[]> {
  const rows = await db.participant.findMany({ where: { roomId }, orderBy: { joinedAt: 'asc' } })
  return rows.map(participantDTO)
}

interface SnapshotBundle {
  participants: Participant[]
  base: Omit<RoomSnapshotDTO, 'myParticipantId' | 'myFranchiseId'>
}

async function gather(roomId: string, prefetchedRoom?: (Room & { ruleProfile: RuleProfile }) | null): Promise<SnapshotBundle | null> {
  const room = prefetchedRoom ?? await db.room.findUnique({ where: { id: roomId }, include: { ruleProfile: true } })
  if (!room) return null

  const rule = toRuleProfileDTO(room.ruleProfile)
  const franchiseIds = parseIds(room.franchiseIdsJson)
  const poolIds = parseIds(room.poolJson)

  const isLobby = room.status === 'LOBBY'
  const skipRetentions = isLobby && rule.retentionPolicy === 'NONE'

  const [franchises, poolPlayers, participants, lotRows, squadRows, chatRows, eventRows, retentionRows] = await Promise.all([
    getCachedFranchises(franchiseIds),
    getCachedPlayersMap(poolIds),
    db.participant.findMany({ where: { roomId: room.id }, orderBy: { joinedAt: 'asc' } }),
    isLobby ? Promise.resolve<AuctionLot[]>([]) : db.auctionLot.findMany({ where: { roomId: room.id }, orderBy: { seq: 'asc' } }),
    skipRetentions ? Promise.resolve([]) : db.squadEntry.findMany({ where: { roomId: room.id }, orderBy: { createdAt: 'asc' } }),
    db.chatMessage.findMany({
      where: { roomId: room.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    db.roomEvent.findMany({
      where: { roomId: room.id },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    skipRetentions ? Promise.resolve([]) : db.roomRetention.findMany({
      where: { roomId: room.id },
      orderBy: { retentionOrder: 'asc' },
    }),
  ])

  // Populate any extra retained player details not in poolIds into poolPlayers
  const missingSquadIds = squadRows.filter((r) => !poolPlayers.has(r.playerId)).map((r) => r.playerId)
  if (missingSquadIds.length > 0) {
    const extraMap = await getCachedPlayersMap(missingSquadIds)
    for (const [id, dto] of extraMap) poolPlayers.set(id, dto)
  }

  const lots: LotDTO[] = lotRows.map((l) => ({
    id: l.id,
    seq: l.seq,
    playerId: l.playerId,
    status: l.status as LotStatus,
    soldToFranchiseId: l.soldToFranchiseId,
    soldPrice: l.soldPrice,
  }))

  const poolPlayersList = poolIds.map((id) => poolPlayers.get(id)).filter((p): p is PlayerDTO => !!p)
  const hammered = new Set(lotRows.map((l) => l.playerId))
  const remainingPlayerIds = poolIds.filter((id) => !hammered.has(id))
  const remainingPlayers = remainingPlayerIds.map((id) => poolPlayers.get(id)).filter((p): p is PlayerDTO => !!p)

  const teams = teamStatesFromRows(squadRows, franchises, rule, poolPlayers, remainingPlayers, poolIds.length > 0)

  const rt = runtimes.get(room.id)
  let runtime: RuntimeDTO | null = rt ? runtimeDTO(rt) : null
  if (!runtime && room.phase) runtime = await reconstructRuntime(room, lotRows, poolPlayers, rule, participants)

  // Bid ladder for the lot under the hammer: from the runtime when hot, else
  // rebuilt from the DB (recovered / completed rooms).
  let bids: LotBidDTO[] = []
  if (rt) {
    bids = rt.lotBids
  } else if (runtime?.lot) {
    const bidRows = await db.bid.findMany({ where: { lotId: runtime.lot.id }, orderBy: { createdAt: 'asc' } })
    bids = bidRows.map((b, i) => ({
      lotId: b.lotId,
      seq: i + 1,
      amount: b.amount,
      franchiseId: b.franchiseId,
      participantId: b.participantId,
    }))
  }

  const chat: ChatMessageDTO[] = chatRows.reverse().map((m) => ({
    id: m.id,
    participantId: m.participantId,
    participantName: m.participantName,
    participantRole: m.participantRole as ParticipantRole,
    franchiseId: m.franchiseId,
    text: m.text,
    at: m.createdAt.getTime(),
  }))

  const recentEvents: RoomEventDTO[] = eventRows.reverse().map((e) => ({
    id: e.id,
    type: e.type,
    at: e.createdAt.getTime(),
    payloadJson: e.payloadJson,
  }))

  const retentions: RetentionRecordDTO[] = retentionRows.map((r) => ({
    id: r.id,
    roomId: r.roomId,
    franchiseId: r.franchiseId,
    playerId: r.playerId,
    retentionOrder: r.retentionOrder,
    price: r.price,
    isUncapped: r.isUncapped,
    isFinalized: r.isFinalized,
    season: r.season,
    provenance: r.provenance as any,
  }))

  return {
    participants,
    base: {
      serverTime: Date.now(),
      room: {
        code: room.code,
        name: room.name,
        status: room.status as RoomStatus,
        format: room.format as AuctionFormat,
        isPublic: room.isPublic,
        hostParticipantId: room.hostParticipantId ?? '',
        ruleProfile: rule,
        createdAt: room.createdAt.getTime(),
        startedAt: room.startedAt ? room.startedAt.getTime() : null,
      },
      participants: participants.map(participantDTO),
      franchises,
      runtime,
      teams,
      lots,
      retentions,
      remainingPlayerIds,
      poolPlayers: poolPlayersList,
      chat,
      recentEvents,
      presence: presenceOf(room.code),
      bids,
    },
  }
}

/** Read-only runtime DTO rebuilt from the DB (COMPLETED rooms after a restart). */
async function reconstructRuntime(
  room: Room,
  lotRows: AuctionLot[],
  playerById: Map<string, PlayerDTO>,
  rule: RuleProfileDTO,
  participants: Participant[],
): Promise<RuntimeDTO> {
  const liveLot = lotRows.find((l) => l.status === 'LIVE') ?? null
  const lastSold = [...lotRows].reverse().find((l) => l.status === 'SOLD') ?? null
  let lot: LotDTO | null = null
  let player: PlayerDTO | null = null
  let currentBid: CurrentBidDTO | null = null
  let nextBidAmount: number | null = null
  if (liveLot) {
    lot = {
      id: liveLot.id,
      seq: liveLot.seq,
      playerId: liveLot.playerId,
      status: 'LIVE',
      soldToFranchiseId: null,
      soldPrice: null,
    }
    player = playerById.get(liveLot.playerId) ?? null
    const lastBid = await db.bid.findFirst({ where: { lotId: liveLot.id }, orderBy: { createdAt: 'desc' } })
    if (lastBid) currentBid = { amount: lastBid.amount, franchiseId: lastBid.franchiseId, participantId: lastBid.participantId }
    nextBidAmount = computeNextBid(player?.basePrice ?? 0, currentBid?.amount ?? null, rule.bidTiers)
  }
  const phase = (room.phase as AuctionPhase | null) ?? null
  let nominatorParticipantId: string | null = null
  if (phase === 'NOMINATION' && room.nominationTurnFranchiseId) {
    nominatorParticipantId =
      participants.find((p) => p.franchiseId === room.nominationTurnFranchiseId && p.isActive)?.id ?? null
  }
  const activeSetId = (room as any).activeSetId ?? (liveLot ? playerById.get(liveLot.playerId)?.playerSetId : null)
  let activeSet: PlayerSetDTO | null = null
  let activeSetOrder: number | null = null
  if (activeSetId) {
    const s = await db.playerSet.findUnique({ where: { id: activeSetId } })
    if (s) {
      activeSet = toPlayerSetDTO(s)
      activeSetOrder = s.order
    }
  }
  let completedSetIds: string[] = []
  try {
    completedSetIds = JSON.parse((room as any).completedSetIdsJson ?? '[]')
  } catch {}

  return {
    roomStatus: room.status as RoomStatus,
    phase,
    lot,
    player,
    currentBid,
    nextBidAmount,
    deadlineAt: room.currentDeadline ? room.currentDeadline.getTime() : null,
    nominatorParticipantId,
    flashUntil: null,
    lastSoldToFranchiseId: lastSold?.soldToFranchiseId ?? null,
    lastSoldPrice: lastSold?.soldPrice ?? null,
    activeSet,
    activeSetOrder,
    completedSetIds,
  }
}

function personalize(b: SnapshotBundle, sessionId: string | null): RoomSnapshotDTO {
  const mine = sessionId ? b.participants.find((p) => p.sessionId === sessionId) : undefined
  return { ...b.base, myParticipantId: mine?.id ?? null, myFranchiseId: mine?.franchiseId ?? null }
}

export async function buildSnapshot(
  roomId: string,
  sessionId: string | null,
  prefetchedRoom?: (Room & { ruleProfile: RuleProfile }) | null,
): Promise<RoomSnapshotDTO | null> {
  const b = await gather(roomId, prefetchedRoom)
  return b ? personalize(b, sessionId) : null
}

/** Send a personalised full snapshot to every socket currently in the room. */
export async function broadcastRoomState(code: string): Promise<void> {
  const io = ctx.io
  if (!io) return
  const room = await db.room.findUnique({ where: { code }, select: { id: true } })
  if (!room) return
  const b = await gather(room.id)
  if (!b) return
  for (const socketId of ctx.roomSockets.get(code) ?? []) {
    const s = io.sockets.sockets.get(socketId)
    if (s?.data.sessionId) s.emit('room:state', personalize(b, s.data.sessionId))
  }
}
