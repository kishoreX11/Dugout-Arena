/**
 * Dugout Arena — deterministic room replay derivation.
 *
 * Pure derivation library (typed, no fetch, no server-only imports): given the
 * persisted Prisma rows for a room (lots with their bids, participants) plus
 * the serialized DTO maps for players / franchises / the rule profile, it
 * produces a timed replay script that the replay page can walk step-by-step.
 *
 * The replay PAGE (built separately) should import ONLY the types from here:
 * `import type { ReplayScript, ReplayStep } from '@/lib/replay'` — type-only
 * imports are erased for client bundles. The route file calls the function.
 *
 * Determinism guarantees (same DB rows → byte-identical script):
 *  - lots are sorted by `seq` asc (unique per room; id asc as a belt-and-braces tiebreak)
 *  - bids within a lot are sorted by `createdAt` asc, then `id` asc
 *  - participants are ACTIVE only, ordered by `joinedAt` asc, then `id` asc
 *  - franchises follow the room's frozen `franchiseIdsJson` order
 *  - every step `at` is monotonic non-decreasing across the whole script and,
 *    when the room has a `startedAt`, never earlier than it
 *
 * Timestamp resolution per step kind:
 *  - LOT_OPEN     → lot.nominatedAt (AuctionLot has no createdAt column)
 *  - BID          → bid.createdAt
 *  - LOT_SOLD     → lot.settledAt ?? lot.deadlineAt
 *  - LOT_UNSOLD   → lot.settledAt ?? lot.deadlineAt
 * A null timestamp falls back to the previous step's timestamp (or the room's
 * startedAt/createdAt for the first step); any timestamp earlier than the
 * previous step (or the room start) is raised to it — one fused pass that
 * enforces the monotonic order. Lots still LIVE when the room ended get their
 * LOT_OPEN + BID steps but no terminal step.
 */

import type { AuctionLot, Bid, Participant, Room } from '@prisma/client'
import type {
  AuctionFormat,
  FranchiseDTO,
  ParticipantRole,
  PlayerDTO,
  RoomStatus,
  RuleProfileDTO,
} from '@shared/types'

// ── Replay steps ─────────────────────────────────────────────────────────────

/** Fields shared by every replay step. */
interface ReplayStepBase {
  /** Epoch ms — resolved; monotonic non-decreasing across the whole script. */
  at: number
  /** Lot sequence number (1-based, nomination order). */
  seq: number
  lotId: string
}

export interface LotOpenStep extends ReplayStepBase {
  kind: 'LOT_OPEN'
  playerId: string
}

export interface BidStep extends ReplayStepBase {
  kind: 'BID'
  /** Bid amount, integer lakh. */
  amount: number
  franchiseId: string
}

export interface LotSoldStep extends ReplayStepBase {
  kind: 'LOT_SOLD'
  playerId: string
  /** Winning franchise ('' only for corrupted SOLD rows missing a buyer). */
  franchiseId: string
  /** Winning price, integer lakh (0 only for corrupted SOLD rows). */
  price: number
}

export interface LotUnsoldStep extends ReplayStepBase {
  kind: 'LOT_UNSOLD'
  playerId: string
}

export type ReplayStep = LotOpenStep | BidStep | LotSoldStep | LotUnsoldStep
export type ReplayStepKind = ReplayStep['kind']

// ── Replay script ────────────────────────────────────────────────────────────

export interface ReplayRoomDTO {
  code: string
  name: string
  format: AuctionFormat
  status: RoomStatus
  isPublic: boolean
  /** Epoch ms. */
  createdAt: number
  startedAt: number | null
  completedAt: number | null
  closedAt: number | null
}

/** Light participant DTO for the replay (all participants ever — disconnects don't erase seats). */
export interface ReplayParticipantDTO {
  id: string
  displayName: string
  franchiseId: string | null
  role: ParticipantRole
}

export interface ReplayScript {
  room: ReplayRoomDTO
  /** The room's franchises, in the room's frozen franchiseIds order. */
  franchises: FranchiseDTO[]
  participants: ReplayParticipantDTO[]
  /** PlayerDTO for every player that appears in any lot, keyed by player id. */
  playersById: Record<string, PlayerDTO>
  /** Ordered event timeline (see ReplayStep). */
  steps: ReplayStep[]
  /**
   * Last step `at` minus first step `at` — for progress-bar math.
   * 0 when there are no steps or exactly one step.
   */
  totalDurationMs: number
  /** The room's rule profile (purse / squad caps for context chips). */
  ruleProfile: RuleProfileDTO
}

// ── Derivation input ─────────────────────────────────────────────────────────

/** An AuctionLot row with its bids included (order-agnostic — sorted inside). */
export type ReplayLotInput = AuctionLot & { bids: Bid[] }

export interface DeriveReplayInput {
  /** Prisma Room row (no includes required; extra relations are harmless). */
  room: Room
  /** The room's lots with their bids (any order — sorted by seq inside). */
  lots: ReplayLotInput[]
  /** Participants (any order; sorted by joinedAt inside — pass ALL rows, not just active). */
  participants: Participant[]
  /** Serialized players keyed by id (a superset is fine — intersected inside). */
  playersById: Record<string, PlayerDTO>
  /** Serialized franchises keyed by id (order comes from the room row). */
  franchisesById: Record<string, FranchiseDTO>
  /** The room's rule profile, already serialized via toRuleProfileDTO. */
  ruleProfile: RuleProfileDTO
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Stable string comparison for deterministic tiebreaks. */
function compareId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

// ── Derivation ───────────────────────────────────────────────────────────────

export function deriveReplayScript(input: DeriveReplayInput): ReplayScript {
  const { room, ruleProfile } = input

  // Deterministic ordering, whatever order the caller passed.
  const lots = [...input.lots].sort((a, b) => a.seq - b.seq || compareId(a.id, b.id))

  // Franchises in the room's frozen order (ids that no longer resolve are dropped).
  let franchiseIds: string[] = []
  try {
    const parsed = JSON.parse(room.franchiseIdsJson) as unknown
    if (Array.isArray(parsed)) franchiseIds = parsed.filter((v): v is string => typeof v === 'string')
  } catch {
    franchiseIds = []
  }
  const franchises = franchiseIds
    .map((id) => input.franchisesById[id])
    .filter((f): f is FranchiseDTO => !!f)

  // ALL participants ever (a row persists after disconnect with its franchise —
  // the engine only flips isActive). Post-room views must show who was AT the
  // table, not who is connected right now. Oldest seat first.
  const participants: ReplayParticipantDTO[] = input.participants
    .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime() || compareId(a.id, b.id))
    .map((p) => ({
      id: p.id,
      displayName: p.displayName,
      franchiseId: p.franchiseId,
      role: p.role as ParticipantRole,
    }))

  // Players that actually appear in a lot, keyed by id (lot insertion order).
  const playersById: Record<string, PlayerDTO> = {}
  for (const lot of lots) {
    const player = input.playersById[lot.playerId]
    if (player && !playersById[lot.playerId]) playersById[lot.playerId] = player
  }

  // ── Timed steps ────────────────────────────────────────────────────────────
  const startedMs = room.startedAt ? room.startedAt.getTime() : null
  const roomCreatedMs = room.createdAt.getTime()
  const steps: ReplayStep[] = []
  // Running "previous step" timestamp. Seeded with startedAt when present so
  // every step is clamped to the room start; stays null for hand-seeded rooms
  // without a startedAt, in which case steps keep their own timestamps.
  let prev: number | null = startedMs

  /** Null → previous step (or room creation); clamped to room start and monotonic. */
  const resolveAt = (raw: Date | null | undefined): number => {
    let t = raw ? raw.getTime() : Number.NaN
    if (!Number.isFinite(t)) t = prev ?? roomCreatedMs
    if (startedMs !== null && t < startedMs) t = startedMs
    if (prev !== null && t < prev) t = prev
    return t
  }

  for (const lot of lots) {
    // LOT_OPEN — the player goes under the hammer.
    const openAt = resolveAt(lot.nominatedAt)
    steps.push({ kind: 'LOT_OPEN', at: openAt, seq: lot.seq, lotId: lot.id, playerId: lot.playerId })
    prev = openAt

    // BID × n — escalation order within the lot.
    const bids = [...lot.bids].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || compareId(a.id, b.id),
    )
    for (const bid of bids) {
      const at = resolveAt(bid.createdAt)
      steps.push({
        kind: 'BID',
        at,
        seq: lot.seq,
        lotId: lot.id,
        amount: bid.amount,
        franchiseId: bid.franchiseId,
      })
      prev = at
    }

    // Terminal step — SOLD / UNSOLD. LIVE lots (room ended mid-lot) get none.
    const settledRaw = lot.settledAt ?? lot.deadlineAt
    if (lot.status === 'SOLD') {
      const at = resolveAt(settledRaw)
      steps.push({
        kind: 'LOT_SOLD',
        at,
        seq: lot.seq,
        lotId: lot.id,
        playerId: lot.playerId,
        franchiseId: lot.soldToFranchiseId ?? '',
        price: lot.soldPrice ?? 0,
      })
      prev = at
    } else if (lot.status === 'UNSOLD') {
      const at = resolveAt(settledRaw)
      steps.push({ kind: 'LOT_UNSOLD', at, seq: lot.seq, lotId: lot.id, playerId: lot.playerId })
      prev = at
    }
  }

  // Progress-bar math (monotonic at ⇒ last ≥ first; Math.max is belt-and-braces).
  const firstAt = steps.length ? steps[0].at : null
  const lastAt = steps.length ? steps[steps.length - 1].at : null
  const totalDurationMs =
    firstAt !== null && lastAt !== null ? Math.max(0, lastAt - firstAt) : 0

  return {
    room: {
      code: room.code,
      name: room.name,
      format: room.format as AuctionFormat,
      status: room.status as RoomStatus,
      isPublic: room.isPublic,
      createdAt: roomCreatedMs,
      startedAt: startedMs,
      completedAt: room.completedAt ? room.completedAt.getTime() : null,
      closedAt: room.closedAt ? room.closedAt.getTime() : null,
    },
    franchises,
    participants,
    playersById,
    steps,
    totalDurationMs,
    ruleProfile,
  }
}
