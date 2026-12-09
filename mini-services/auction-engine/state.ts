/**
 * Dugout Arena engine — in-memory runtime state container.
 *
 * A RoomRuntime exists in memory for every room whose auction is LIVE or
 * PAUSED (and lingers for COMPLETED rooms so late viewers see the final
 * state). It is THE authoritative live state; everything else is rebuilt
 * from the database on recovery.
 *
 * INVARIANT: every mutation of a RoomRuntime happens while holding the room
 * lock (withRoomLock). Timer callbacks and socket handlers acquire the lock
 * before touching runtime state, which serialises bids vs. deadlines vs.
 * host actions within a room.
 */
import type {
  AuctionPhase,
  CurrentBidDTO,
  FranchiseDTO,
  LotBidDTO,
  LotDTO,
  PlayerDTO,
  PlayerSetDTO,
  RuleProfileDTO,
  RuntimeDTO,
  TeamStateDTO,
} from '../../shared/types'

export interface CachedParticipant {
  id: string
  role: string
  franchiseId: string | null
  isActive: boolean
}

export interface RoomRuntime {
  roomId: string
  code: string
  /** Mirrors Room.status for rooms the engine is tracking (LIVE | PAUSED | COMPLETED). */
  status: 'LIVE' | 'PAUSED' | 'COMPLETED'
  phase: AuctionPhase | null
  /** Current (or, during a flash, just-settled) lot. Null in NOMINATION. */
  lot: LotDTO | null
  /** Player under the hammer (kept alongside lot). */
  lotPlayer: PlayerDTO | null
  basePrice: number
  currentBid: CurrentBidDTO | null
  nextBidAmount: number | null
  /** Authoritative epoch-ms deadline for the current phase (bid or nomination). */
  deadlineAt: number | null
  nominatorParticipantId: string | null
  nominationTurnFranchiseId: string | null
  flashUntil: number | null
  lastSoldToFranchiseId: string | null
  lastSoldPrice: number | null
  /** Escalation ladder for the lot under the hammer (oldest first); reset on each new lot. */
  lotBids: LotBidDTO[]
  /** Pool players that have NOT yet gone under the hammer (sold or unsold players never return). */
  remaining: Set<string>
  /** Full frozen pool (playerId → PlayerDTO), fixed at host:start. */
  poolPlayers: Map<string, PlayerDTO>
  rule: RuleProfileDTO
  /** Room franchises ordered by `order` (nomination rotation order). */
  franchises: FranchiseDTO[]
  timer: ReturnType<typeof setTimeout> | null
  /** Remaining ms frozen when the room was paused (null when not paused / unknown). */
  pausedRemainingMs: number | null
  /** Promise chain used as the per-room async lock. */
  lock: Promise<unknown>
  /** Sequential sets & automatic player selection (Phase 09) */
  activeSetId: string | null
  activeSet: PlayerSetDTO | null
  playerSets: PlayerSetDTO[]
  completedSetIds: Set<string>
  /** In-memory fast-path caches & background DB write queue for microsecond bids */
  participantsBySession: Map<string, CachedParticipant>
  teamStates: TeamStateDTO[] | null
  seenBidKeys: Set<string>
  persistQueue: Promise<void>
}

/** roomId → runtime */
export const runtimes = new Map<string, RoomRuntime>()
/** roomCode → roomId */
export const codeToRoomId = new Map<string, string>()

/** Serialize background DB writes on a room without blocking socket acks/broadcasts. */
export function enqueuePersist(rt: RoomRuntime, label: string, fn: () => Promise<void>): void {
  rt.persistQueue = rt.persistQueue.then(fn, fn).catch((err) => {
    console.error(`[engine] background persist failed (${label}) room ${rt.code}:`, err)
  })
}

export function runtimeDTO(rt: RoomRuntime): RuntimeDTO {
  const remainingInActiveSet = rt.activeSetId
    ? [...rt.remaining].filter((id) => rt.poolPlayers.get(id)?.playerSetId === rt.activeSetId).length
    : 0

  return {
    roomStatus: rt.status,
    phase: rt.phase,
    lot: rt.lot,
    player: rt.lotPlayer,
    currentBid: rt.currentBid,
    nextBidAmount: rt.nextBidAmount,
    deadlineAt: rt.deadlineAt,
    nominatorParticipantId: rt.nominatorParticipantId,
    flashUntil: rt.flashUntil,
    lastSoldToFranchiseId: rt.lastSoldToFranchiseId,
    lastSoldPrice: rt.lastSoldPrice,
    activeSet: rt.activeSet,
    activeSetOrder: rt.activeSet?.order ?? null,
    completedSetIds: [...rt.completedSetIds],
    remainingInActiveSet,
    totalSets: rt.playerSets.length,
  }
}

/**
 * Serialise async work per room. Callbacks run one-at-a-time in submission
 * order; the chain never breaks because errors are swallowed after the
 * caller sees them.
 */
export function withRoomLock<T>(rt: RoomRuntime, fn: () => Promise<T>): Promise<T> {
  const run = rt.lock.then(fn, fn)
  rt.lock = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

export function clearTimer(rt: RoomRuntime): void {
  if (rt.timer) {
    clearTimeout(rt.timer)
    rt.timer = null
  }
}

/** Arm a one-shot timer whose callback re-enters through the room lock. */
export function armTimer(rt: RoomRuntime, ms: number, fire: (rt: RoomRuntime) => void): void {
  clearTimer(rt)
  rt.timer = setTimeout(() => {
    rt.timer = null
    fire(rt)
  }, Math.max(0, ms))
}

/** Remove a runtime from memory (stops its timers). */
export function unloadRuntime(rt: RoomRuntime): void {
  clearTimer(rt)
  codeToRoomId.delete(rt.code)
  runtimes.delete(rt.roomId)
}
