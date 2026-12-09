/**
 * Dugout Arena engine — the authoritative auction state machine.
 *
 * Locking: every function in this file that mutates a RoomRuntime MUST be
 * called while holding the room lock (withRoomLock). Socket handlers and
 * timer callbacks acquire the lock; these functions assume it.
 *
 * Persistence: every phase transition is written to the Room row (phase,
 * currentLotId, currentDeadline, nominationTurnFranchiseId) plus a RoomEvent,
 * so a crashed engine can reconstruct and continue (see ensureRuntime).
 */
import { randomUUID } from 'crypto'
import type { Participant, Player, PlayerSet, Room, RuleProfile } from '@prisma/client'
import { db } from './db'
import { toRuleProfileDTO } from './serialize'
import { getCachedFranchises, getCachedPlayerSets, getCachedPlayersMap } from './catalog-cache'
import { armTimer, clearTimer, codeToRoomId, runtimes, runtimeDTO, withRoomLock, type CachedParticipant, type RoomRuntime } from './state'
import { computeTeamStates } from './teams'
import { broadcastRoomState } from './snapshot'
import { emitToRoom } from './context'
import { minSquadReserve, nextBidAmount as computeNextBid } from '../../shared/rules'
import { ROOM_EVENTS } from '../../shared/constants'
import { ALL_ROLES, type AuctionPhase, type CurrentBidDTO, type FranchiseDTO, type FranchiseValidationReportDTO, type LotBidDTO, type LotDTO, type LotStatus, type PlayerDTO, type PlayerSetDTO } from '../../shared/types'

const SOLD_FLASH_MS = 4000
const UNSOLD_FLASH_MS = 2500
/** Grace for bids that left the browser just before the hammer fell. */
export const BID_GRACE_MS = 250
/** Fresh window granted on resume when the frozen remainder is unknown/past. */
const RESUME_FALLBACK_MS = 5000

// ── helpers ──────────────────────────────────────────────────────────────────

function parseIds(json: string | null): string[] {
  try {
    const v = JSON.parse(json ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function lotDTO(l: { id: string; seq: number; playerId: string; status: string; soldToFranchiseId: string | null; soldPrice: number | null }): LotDTO {
  return { id: l.id, seq: l.seq, playerId: l.playerId, status: l.status as LotStatus, soldToFranchiseId: l.soldToFranchiseId, soldPrice: l.soldPrice }
}

export function remainingPlayersOf(rt: RoomRuntime): PlayerDTO[] {
  const out: PlayerDTO[] = []
  for (const id of rt.remaining) {
    const p = rt.poolPlayers.get(id)
    if (p) out.push(p)
  }
  return out
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = a[i]
    a[i] = a[j]
    a[j] = tmp
  }
  return a
}

// ── timers ───────────────────────────────────────────────────────────────────

/** Arm (or re-arm) the deadline timer for the current phase. */
export function armDeadline(rt: RoomRuntime): void {
  if (rt.status !== 'LIVE' || rt.deadlineAt == null) return
  armTimer(rt, rt.deadlineAt - Date.now(), (r) => {
    void withRoomLock(r, () => onDeadlineFire(r)).catch((e) => console.error(`[engine] deadline error room ${r.code}:`, e))
  })
}

function armFlash(rt: RoomRuntime): void {
  const ms = rt.flashUntil != null ? rt.flashUntil - Date.now() : 0
  armTimer(rt, Math.max(0, ms), (r) => {
    void withRoomLock(r, () => advanceAfterFlash(r)).catch((e) => console.error(`[engine] flash advance error room ${r.code}:`, e))
  })
}

/** Re-arm a flash timer for the remaining flash window (used by host:resume). */
export function armFlashFor(rt: RoomRuntime, ms: number): void {
  armTimer(rt, Math.max(0, ms), (r) => {
    void withRoomLock(r, () => advanceAfterFlash(r)).catch((e) => console.error(`[engine] flash advance error room ${r.code}:`, e))
  })
}

/** Timer fired at a phase deadline — settle the lot. */
async function onDeadlineFire(rt: RoomRuntime): Promise<void> {
  if (rt.status !== 'LIVE') return // paused/closed between fire and lock
  const now = Date.now()
  if (rt.phase === 'BIDDING' || rt.phase === 'BIDDING_ACTIVE') {
    // A bid accepted while we waited for the lock may have extended the clock.
    if (rt.deadlineAt != null && now < rt.deadlineAt) {
      armDeadline(rt)
      return
    }
    await settleCurrentLot(rt, 'auto')
  }
}

// ── pool building (host:start) ───────────────────────────────────────────────

/**
 * Build the frozen auction pool: all players when the room wants the whole
 * catalog, otherwise marquee players first (if the size allows) plus a
 * shuffled, role-balanced remainder. Ordered marquee-first when the profile
 * says so, shuffled otherwise.
 */
export function buildPoolIds(players: Player[], poolSize: number, marqueeFirst: boolean): string[] {
  if (poolSize >= players.length) {
    const base = shuffle(players)
    return marqueeFirst
      ? [...base.filter((p) => p.isMarquee).map((p) => p.id), ...base.filter((p) => !p.isMarquee).map((p) => p.id)]
      : base.map((p) => p.id)
  }
  const marquee = players.filter((p) => p.isMarquee)
  const marqueeTake = marquee.slice(0, Math.min(marquee.length, poolSize))
  let slots = poolSize - marqueeTake.length
  const rest = shuffle(players.filter((p) => !p.isMarquee))
  // Round-robin across roles so tiny pools aren't 4 batters and nothing else.
  const queues = ALL_ROLES.map((role) => rest.filter((p) => p.role === role))
  const picked: Player[] = []
  while (picked.length < slots) {
    const before = picked.length
    for (const q of queues) {
      if (q.length > 0 && picked.length < slots) picked.push(q.shift() as Player)
    }
    if (picked.length === before) break
  }
  const pool = [...marqueeTake, ...picked]
  return marqueeFirst ? pool.map((p) => p.id) : shuffle(pool).map((p) => p.id)
}

// ── nomination rotation ──────────────────────────────────────────────────────

export interface NominatorChoice {
  franchiseId: string
  participantId: string | null
}

/**
 * Next nomination turn: rotate franchise order after `afterFranchiseId`,
 * considering only claimed franchises that can still compete. Prefer teams
 * with an ACTIVE participant; if none qualifies, return the first candidate
 * with a null participant (the engine auto-nominates when that clock runs
 * out). Null when no candidate exists at all.
 */
export function pickNominator(
  franchises: FranchiseDTO[],
  participants: Participant[],
  canCompeteByFranchise: Map<string, boolean>,
  afterFranchiseId: string | null,
): NominatorChoice | null {
  const n = franchises.length
  if (n === 0) return null
  const startIdx = afterFranchiseId ? franchises.findIndex((f) => f.id === afterFranchiseId) : -1
  const ordered: FranchiseDTO[] = []
  for (let i = 1; i <= n; i++) ordered.push(franchises[(startIdx + i + n) % n])
  const candidates = ordered.filter(
    (f) => canCompeteByFranchise.get(f.id) === true && participants.some((p) => p.franchiseId === f.id),
  )
  if (candidates.length === 0) return null
  for (const f of candidates) {
    const active = participants.find((p) => p.franchiseId === f.id && p.isActive)
    if (active) return { franchiseId: f.id, participantId: active.id }
  }
  return { franchiseId: candidates[0].id, participantId: null }
}

// ── state transitions (all assume the room lock is held) ─────────────────────

/**
 * Phase 09 Core Live Auction Workflow:
 * Sequential Player Sets -> Random Selection within Active Set -> Bidding -> Sold/Unsold -> Next Player
 */
export async function selectAndPresentNextPlayer(rt: RoomRuntime): Promise<LotDTO | null> {
  if (rt.status !== 'LIVE') return null
  clearTimer(rt)

  // 1. Verify team competition capacity
  const remainingPlayers = remainingPlayersOf(rt)
  const teams = await computeTeamStates({
    roomId: rt.roomId,
    franchises: rt.franchises,
    rule: rt.rule,
    poolPlayers: rt.poolPlayers,
    remainingPlayers,
    started: true,
  })
  const participants = await db.participant.findMany({ where: { roomId: rt.roomId } })
  const claimed = new Set(participants.filter((p) => p.franchiseId).map((p) => p.franchiseId as string))
  const anyClaimedTeamCanCompete = teams.some((t) => claimed.has(t.franchiseId) && t.canCompete)

  if (rt.remaining.size === 0 || !anyClaimedTeamCanCompete) {
    await completeAuction(rt)
    return null
  }

  // 2. Determine active player set in configured sequence (order: 'asc')
  const orderedSets = [...rt.playerSets].sort((a, b) => a.order - b.order)
  let activeSet: PlayerSetDTO | null = rt.activeSetId
    ? orderedSets.find((s) => s.id === rt.activeSetId) ?? null
    : null

  let pendingInSet: string[] = []
  if (activeSet) {
    pendingInSet = [...rt.remaining].filter(
      (id) => rt.poolPlayers.get(id)?.playerSetId === activeSet?.id
    )
  }

  // If current set is exhausted, mark completed and advance to the next configured set
  if (!activeSet || pendingInSet.length === 0) {
    if (activeSet) {
      rt.completedSetIds.add(activeSet.id)
      await db.roomEvent.create({
        data: {
          roomId: rt.roomId,
          type: ROOM_EVENTS.SET_COMPLETED,
          payloadJson: JSON.stringify({ setId: activeSet.id, setKey: activeSet.key, order: activeSet.order, name: activeSet.name }),
        },
      })
    }

    const nextSet = orderedSets.find(
      (s) => !rt.completedSetIds.has(s.id) && [...rt.remaining].some((id) => rt.poolPlayers.get(id)?.playerSetId === s.id)
    )

    if (!nextSet) {
      await completeAuction(rt)
      return null
    }

    activeSet = nextSet
    rt.activeSetId = nextSet.id
    rt.activeSet = nextSet
    pendingInSet = [...rt.remaining].filter((id) => rt.poolPlayers.get(id)?.playerSetId === nextSet.id)

    await db.roomEvent.create({
      data: {
        roomId: rt.roomId,
        type: ROOM_EVENTS.SET_CHANGED,
        payloadJson: JSON.stringify({ setId: nextSet.id, setKey: nextSet.key, order: nextSet.order, name: nextSet.name }),
      },
    })
  }

  // 3. Random selection without replacement within the active set
  const randIdx = Math.floor(Math.random() * pendingInSet.length)
  const selectedPlayerId = pendingInSet[randIdx]
  const player = rt.poolPlayers.get(selectedPlayerId)
  if (!player) {
    rt.remaining.delete(selectedPlayerId)
    return selectAndPresentNextPlayer(rt)
  }

  return await createLot(rt, selectedPlayerId, null, true)
}

/**
 * Create a lot and move to BIDDING. Returns the lot DTO.
 */
export async function createLot(
  rt: RoomRuntime,
  playerId: string,
  nominatedByParticipantId: string | null,
  auto: boolean,
): Promise<LotDTO | null> {
  if (rt.status !== 'LIVE') return null
  const player = rt.poolPlayers.get(playerId)
  if (!player || !rt.remaining.has(playerId)) return null

  const now = Date.now()
  const lotCount = await db.auctionLot.count({ where: { roomId: rt.roomId } })
  const seq = lotCount + 1
  const deadlineAt = now + rt.rule.bidSeconds * 1000
  const lotId = randomUUID()

  const [lot] = await db.$transaction([
    db.auctionLot.create({
      data: {
        id: lotId,
        roomId: rt.roomId,
        playerId,
        seq,
        status: 'LIVE',
        nominatedByParticipant: nominatedByParticipantId,
        nominatedAt: new Date(now),
        deadlineAt: new Date(deadlineAt),
        playerSetId: rt.activeSetId,
      },
    }),
    db.room.update({
      where: { id: rt.roomId },
      data: {
        phase: 'BIDDING',
        currentLotId: lotId,
        currentDeadline: new Date(deadlineAt),
        activeSetId: rt.activeSetId,
        completedSetIdsJson: JSON.stringify([...rt.completedSetIds]),
        nominationTurnFranchiseId: null,
      },
    }),
    db.roomEvent.create({
      data: {
        roomId: rt.roomId,
        type: ROOM_EVENTS.PLAYER_SELECTED,
        payloadJson: JSON.stringify({
          lotId,
          playerId,
          seq,
          setId: rt.activeSetId,
          setName: rt.activeSet?.name,
          setOrder: rt.activeSet?.order,
          auto,
        }),
      },
    }),
  ])

  rt.remaining.delete(playerId)
  rt.phase = 'BIDDING'
  rt.lot = { id: lot.id, seq, playerId, status: 'LIVE', soldToFranchiseId: null, soldPrice: null }
  rt.lotPlayer = player
  rt.basePrice = player.basePrice
  rt.currentBid = null
  rt.nextBidAmount = player.basePrice
  rt.deadlineAt = deadlineAt
  rt.nominatorParticipantId = null
  rt.nominationTurnFranchiseId = null
  rt.flashUntil = null
  rt.lotBids = []
  rt.seenBidKeys.clear()
  armDeadline(rt)
  emitToRoom(rt.code, 'runtime:update', { runtime: runtimeDTO(rt), serverTime: Date.now(), remainingPlayerIds: [...rt.remaining] })
  await broadcastRoomState(rt.code)
  return rt.lot
}

/**
 * Deadline reached (or host skipped): settle the current lot — SOLD to the
 * highest bidder, or UNSOLD. Flash banner follows, then advanceAfterFlash.
 */
export async function settleCurrentLot(rt: RoomRuntime, mode: 'auto' | 'forceUnsold'): Promise<boolean> {
  if (rt.phase !== 'BIDDING' || !rt.lot || !rt.lotPlayer) return false
  clearTimer(rt)
  await rt.persistQueue

  const now = Date.now()
  const bid = rt.currentBid
  let sold = mode === 'auto' && bid != null
  const lotId = rt.lot.id
  const playerId = rt.lotPlayer.id

  await db.$transaction(async (tx) => {
    const lotRecord = await tx.auctionLot.findUnique({ where: { id: lotId } })
    if (!lotRecord || lotRecord.status !== 'LIVE') {
      // Idempotent: already settled
      return
    }

    const roomRecord = await tx.room.findUnique({ where: { id: rt.roomId } })
    if (!roomRecord || (roomRecord.status !== 'LIVE' && roomRecord.status !== 'PAUSED')) {
      return
    }

    if (sold && bid) {
      // 1. Verify player is not already owned in this room
      const existingSquad = await tx.squadEntry.findUnique({
        where: { roomId_playerId: { roomId: rt.roomId, playerId } },
      })
      if (existingSquad) {
        console.warn(`[engine] Player ${playerId} already has a squad entry in room ${rt.roomId}. Reverting to UNSOLD.`)
        sold = false
      }

      // 2. Authoritative squad & purse validation
      if (sold) {
        const currentSquad = await tx.squadEntry.findMany({
          where: { roomId: rt.roomId, franchiseId: bid.franchiseId },
        })
        const currentSpent = currentSquad.reduce((sum, r) => sum + r.price, 0)
        const isOverseas = rt.poolPlayers.get(playerId)?.isOverseas ?? false
        const currentOverseas = currentSquad.filter((r) => rt.poolPlayers.get(r.playerId)?.isOverseas).length

        // Check purse
        if (currentSpent + bid.amount > rt.rule.purse) {
          console.warn(`[engine] Purchase rejected: Franchise ${bid.franchiseId} purse exceeded. Reverting to UNSOLD.`)
          sold = false
        }
        // Check max squad
        else if (currentSquad.length >= rt.rule.maxSquad) {
          console.warn(`[engine] Purchase rejected: Franchise ${bid.franchiseId} squad is full. Reverting to UNSOLD.`)
          sold = false
        }
        // Check overseas limit
        else if (isOverseas && currentOverseas >= rt.rule.maxOverseas) {
          console.warn(`[engine] Purchase rejected: Franchise ${bid.franchiseId} overseas cap reached. Reverting to UNSOLD.`)
          sold = false
        }
        // Check min squad reserve
        else if (rt.rule.enforceMinSquadReserve) {
          const remaining = remainingPlayersOf(rt).filter((p) => p.id !== playerId)
          const cheapestRemaining = remaining.length > 0 ? Math.min(...remaining.map((p) => p.basePrice)) : 20
          const reserve = minSquadReserve(rt.rule, currentSquad.length, cheapestRemaining)
          if (rt.rule.purse - (currentSpent + bid.amount) < reserve) {
            console.warn(`[engine] Purchase rejected: Franchise ${bid.franchiseId} minimum squad reserve violated. Reverting to UNSOLD.`)
            sold = false
          }
        }
      }
    }

    if (sold && bid) {
      await tx.auctionLot.update({
        where: { id: lotId },
        data: { status: 'SOLD', soldToFranchiseId: bid.franchiseId, soldPrice: bid.amount, settledAt: new Date(now) },
      })
      await tx.squadEntry.create({
        data: {
          roomId: rt.roomId,
          franchiseId: bid.franchiseId,
          playerId,
          lotId,
          price: bid.amount,
          acquisitionType: 'AUCTION',
        },
      })
      await tx.roomEvent.create({
        data: {
          roomId: rt.roomId,
          type: ROOM_EVENTS.LOT_SOLD,
          payloadJson: JSON.stringify({ lotId, playerId, franchiseId: bid.franchiseId, price: bid.amount, participantId: bid.participantId }),
        },
      })
    } else {
      await tx.auctionLot.update({ where: { id: lotId }, data: { status: 'UNSOLD', settledAt: new Date(now) } })
      await tx.roomEvent.create({
        data: {
          roomId: rt.roomId,
          type: ROOM_EVENTS.LOT_UNSOLD,
          payloadJson: JSON.stringify({ lotId, playerId, forced: mode === 'forceUnsold' }),
        },
      })
    }
    await tx.room.update({ where: { id: rt.roomId }, data: { phase: sold ? 'SOLD_FLASH' : 'UNSOLD_FLASH', currentDeadline: null } })
  }, { maxWait: 15000, timeout: 25000 })

  const flashMs = sold ? SOLD_FLASH_MS : UNSOLD_FLASH_MS
  rt.phase = sold ? 'SOLD_FLASH' : 'UNSOLD_FLASH'
  rt.lot = {
    ...rt.lot,
    status: sold ? 'SOLD' : 'UNSOLD',
    soldToFranchiseId: sold && bid ? bid.franchiseId : null,
    soldPrice: sold && bid ? bid.amount : null,
  }
  rt.deadlineAt = null
  rt.nextBidAmount = null
  rt.flashUntil = now + flashMs
  if (sold && bid) {
    rt.lastSoldToFranchiseId = bid.franchiseId
    rt.lastSoldPrice = bid.amount
  }

  if (sold) {
    const teams = await computeTeamStates({
      roomId: rt.roomId,
      franchises: rt.franchises,
      rule: rt.rule,
      poolPlayers: rt.poolPlayers,
      remainingPlayers: remainingPlayersOf(rt),
      started: true,
    })
    rt.teamStates = teams
    emitToRoom(rt.code, 'lot:sold', { lot: rt.lot, teams, runtime: runtimeDTO(rt), serverTime: Date.now() })
  } else {
    rt.teamStates = null
    emitToRoom(rt.code, 'lot:unsold', { lot: rt.lot, runtime: runtimeDTO(rt), serverTime: Date.now() })
  }
  armFlash(rt)
  return true
}

/**
 * Flash window over: remove the settled player from the pool, then
 * automatically advance to the next player in the active set or next set.
 */
export async function advanceAfterFlash(rt: RoomRuntime): Promise<void> {
  if (rt.phase !== 'SOLD_FLASH' && rt.phase !== 'UNSOLD_FLASH') return
  clearTimer(rt)

  rt.lot = null
  rt.lotPlayer = null
  rt.currentBid = null
  rt.nextBidAmount = null
  rt.flashUntil = null
  rt.deadlineAt = null
  rt.lotBids = []

  // Automatic progression to next player in active set / sequence
  await selectAndPresentNextPlayer(rt)
}

/** Auction over — validate every franchise squad and purse honestly without fabricating data. */
export async function completeAuction(rt: RoomRuntime): Promise<void> {
  if (rt.status === 'COMPLETED' && rt.phase === 'COMPLETED') {
    return
  }
  clearTimer(rt)
  const now = Date.now()
  rt.phase = 'COMPLETED'
  rt.status = 'COMPLETED'
  rt.deadlineAt = null
  rt.nominatorParticipantId = null
  rt.pausedRemainingMs = null

  const lots = await db.auctionLot.findMany({ where: { roomId: rt.roomId }, select: { status: true, soldPrice: true } })
  const soldCount = lots.filter((l) => l.status === 'SOLD').length
  const totalSpent = lots.reduce((s, l) => s + (l.status === 'SOLD' ? (l.soldPrice ?? 0) : 0), 0)

  // PHASE 11: Comprehensive Auction Completion & Squad Validation Report
  const teams = await computeTeamStates({
    roomId: rt.roomId,
    franchises: rt.franchises,
    rule: rt.rule,
    poolPlayers: rt.poolPlayers,
    remainingPlayers: [],
    started: true,
  })

  const franchiseReports: FranchiseValidationReportDTO[] = teams.map((t) => {
    const f = rt.franchises.find((fr) => fr.id === t.franchiseId)
    const squadSize = t.squad.length
    const retainedCount = t.squad.filter((s) => s.acquisitionType === 'RETAINED').length
    const auctionCount = t.squad.filter((s) => s.acquisitionType === 'AUCTION').length
    const minSquadSatisfied = squadSize >= rt.rule.minSquad
    const maxSquadRespected = squadSize <= rt.rule.maxSquad
    const overseasLimitRespected = t.overseasCount <= rt.rule.maxOverseas
    const isComplete = minSquadSatisfied && maxSquadRespected && overseasLimitRespected

    return {
      franchiseId: t.franchiseId,
      franchiseName: f?.name ?? 'Unknown',
      finalSquadSize: squadSize,
      minSquadRequired: rt.rule.minSquad,
      maxSquadAllowed: rt.rule.maxSquad,
      minSquadSatisfied,
      maxSquadRespected,
      isComplete,
      remainingPurse: t.purseRemaining,
      initialPurse: t.initialPurse ?? rt.rule.purse,
      retentionExpenditure: t.retentionSpent ?? 0,
      auctionExpenditure: t.auctionSpent ?? 0,
      totalExpenditure: t.spent,
      retainedPlayerCount: retainedCount,
      auctionPurchasedPlayerCount: auctionCount,
      overseasPlayerCount: t.overseasCount,
      maxOverseasAllowed: rt.rule.maxOverseas,
      overseasLimitRespected,
      roleDistribution: t.roleCounts ?? {
        BATTER: 0,
        BOWLER: 0,
        ALL_ROUNDER: 0,
        WICKETKEEPER: 0,
      },
    }
  })

  await db.$transaction([
    db.room.update({
      where: { id: rt.roomId },
      data: { status: 'COMPLETED', completedAt: new Date(now), phase: 'COMPLETED', currentDeadline: null },
    }),
    db.roomEvent.create({
      data: {
        roomId: rt.roomId,
        type: ROOM_EVENTS.AUCTION_COMPLETED,
        payloadJson: JSON.stringify({
          soldCount,
          unsoldCount: lots.length - soldCount,
          totalSpent,
          franchiseReports,
        }),
      },
    }),
  ])
  console.log(`[engine] room ${rt.code} COMPLETED — ${soldCount} sold, ${lots.length - soldCount} unsold, ${totalSpent} L spent`)
  await broadcastRoomState(rt.code)
}

// ── crash recovery ───────────────────────────────────────────────────────────

async function buildRuntimeFromDb(room: Room & { ruleProfile: RuleProfile }): Promise<RoomRuntime> {
  const rule = toRuleProfileDTO(room.ruleProfile)
  const franchiseIds = parseIds(room.franchiseIdsJson)
  const poolIds = parseIds(room.poolJson)

  const [franchises, poolPlayers, playerSets, lots, participantRows] = await Promise.all([
    getCachedFranchises(franchiseIds),
    getCachedPlayersMap(poolIds),
    getCachedPlayerSets(),
    db.auctionLot.findMany({ where: { roomId: room.id }, orderBy: { seq: 'asc' } }),
    db.participant.findMany({
      where: { roomId: room.id },
      select: { id: true, sessionId: true, role: true, franchiseId: true, isActive: true },
    }),
  ])

  const participantsBySession = new Map<string, CachedParticipant>(
    participantRows.map((p) => [p.sessionId, { id: p.id, role: p.role, franchiseId: p.franchiseId, isActive: p.isActive }]),
  )

  const hammered = new Set(lots.map((l) => l.playerId))
  const remaining = new Set(poolIds.filter((id) => !hammered.has(id)))

  const liveLot = lots.find((l) => l.status === 'LIVE') ?? null
  const lastSold = [...lots].reverse().find((l) => l.status === 'SOLD') ?? null

  let currentBid: CurrentBidDTO | null = null
  let nextBid: number | null = null
  let lot: LotDTO | null = null
  let lotPlayer: PlayerDTO | null = null
  let basePrice = 0
  let lotBids: LotBidDTO[] = []
  if (liveLot) {
    lot = lotDTO(liveLot)
    lotPlayer = poolPlayers.get(liveLot.playerId) ?? null
    basePrice = lotPlayer?.basePrice ?? 0
    const bidRows = await db.bid.findMany({ where: { lotId: liveLot.id }, orderBy: { createdAt: 'asc' } })
    lotBids = bidRows.map((b, i) => ({
      lotId: b.lotId,
      seq: i + 1,
      amount: b.amount,
      franchiseId: b.franchiseId,
      participantId: b.participantId,
    }))
    const lastBid = bidRows.length ? bidRows[bidRows.length - 1] : null
    if (lastBid) currentBid = { amount: lastBid.amount, franchiseId: lastBid.franchiseId, participantId: lastBid.participantId }
    nextBid = computeNextBid(basePrice, currentBid?.amount ?? null, rule.bidTiers)
  }

  // Sequential sets reconstruction
  let completedSetIds = new Set<string>(parseIds((room as any).completedSetIdsJson))
  for (const s of playerSets) {
    const setPoolPlayerIds = poolIds.filter((id) => poolPlayers.get(id)?.playerSetId === s.id)
    if (setPoolPlayerIds.length > 0 && setPoolPlayerIds.every((id) => hammered.has(id))) {
      completedSetIds.add(s.id)
    }
  }

  let activeSetId = liveLot
    ? (poolPlayers.get(liveLot.playerId)?.playerSetId ?? (room as any).activeSetId ?? null)
    : ((room as any).activeSetId ?? null)

  if (!activeSetId || ![...remaining].some((id) => poolPlayers.get(id)?.playerSetId === activeSetId)) {
    const nextSet = playerSets.find(
      (s) => !completedSetIds.has(s.id) && [...remaining].some((id) => poolPlayers.get(id)?.playerSetId === s.id)
    )
    if (nextSet) activeSetId = nextSet.id
  }
  const activeSet = activeSetId ? playerSets.find((s) => s.id === activeSetId) ?? null : null

  return {
    roomId: room.id,
    code: room.code,
    status: room.status === 'PAUSED' ? 'PAUSED' : 'LIVE',
    phase: (room.phase as AuctionPhase | null) ?? null,
    lot,
    lotPlayer,
    basePrice,
    currentBid,
    nextBidAmount: liveLot ? nextBid : null,
    deadlineAt: room.currentDeadline ? room.currentDeadline.getTime() : null,
    nominatorParticipantId: null,
    nominationTurnFranchiseId: null,
    flashUntil: null,
    lastSoldToFranchiseId: lastSold?.soldToFranchiseId ?? null,
    lastSoldPrice: lastSold?.soldPrice ?? null,
    lotBids,
    remaining,
    poolPlayers,
    rule,
    franchises,
    timer: null,
    pausedRemainingMs: null,
    lock: Promise.resolve(),
    activeSetId,
    activeSet,
    playerSets,
    completedSetIds,
    participantsBySession,
    teamStates: null,
    seenBidKeys: new Set<string>(),
    persistQueue: Promise.resolve(),
  }
}

/** Reconcile a freshly loaded runtime with wall-clock time (lock held). */
async function recover(rt: RoomRuntime, room: Room & { ruleProfile: RuleProfile }): Promise<void> {
  const now = Date.now()
  if (rt.status === 'PAUSED') {
    if ((rt.phase === 'BIDDING' || rt.phase === 'BIDDING_ACTIVE') && rt.deadlineAt != null) {
      const left = rt.deadlineAt - now
      rt.pausedRemainingMs = left > 0 ? left : RESUME_FALLBACK_MS
    }
    return
  }
  if (rt.phase === 'BIDDING' || rt.phase === 'BIDDING_ACTIVE') {
    if (rt.deadlineAt != null && now > rt.deadlineAt) {
      console.log(`[engine] recovering room ${rt.code}: bid deadline passed while engine was down — settling now`)
      await settleCurrentLot(rt, 'auto')
    } else {
      armDeadline(rt)
    }
  } else if (rt.phase === 'SOLD_FLASH' || rt.phase === 'UNSOLD_FLASH') {
    // The lot is already settled in DB; advance to next player immediately.
    await advanceAfterFlash(rt)
  } else if (rt.phase === 'PLAYER_SELECTION' || rt.phase === 'NEXT_PLAYER' || rt.phase === 'NOMINATION') {
    console.log(`[engine] recovering room ${rt.code}: selecting next player`)
    await selectAndPresentNextPlayer(rt)
  }
}

const ensurePending = new Map<string, Promise<RoomRuntime | null>>()

async function doEnsureRuntime(roomId: string): Promise<RoomRuntime | null> {
  const room = await db.room.findUnique({ where: { id: roomId }, include: { ruleProfile: true } })
  if (!room) return null
  if (room.status !== 'LIVE' && room.status !== 'PAUSED') return null
  const rt = await buildRuntimeFromDb(room)
  runtimes.set(rt.roomId, rt)
  codeToRoomId.set(rt.code, rt.roomId)
  console.log(`[engine] runtime loaded for room ${rt.code} (status=${rt.status} phase=${rt.phase} remaining=${rt.remaining.size})`)
  await withRoomLock(rt, () => recover(rt, room))
  return rt
}

/**
 * Get (or lazily load + recover) the runtime for a room. Returns null for
 * rooms that aren't LIVE/PAUSED. Concurrent calls share one load promise.
 */
export function ensureRuntime(roomId: string): Promise<RoomRuntime | null> {
  const existing = runtimes.get(roomId)
  if (existing) return Promise.resolve(existing)
  let p = ensurePending.get(roomId)
  if (!p) {
    p = doEnsureRuntime(roomId).finally(() => ensurePending.delete(roomId))
    ensurePending.set(roomId, p)
  }
  return p
}
