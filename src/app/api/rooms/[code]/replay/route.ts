import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { fail, ok } from '@/lib/api'
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@shared/constants'
import { toFranchiseDTO, toPlayerDTO, toRuleProfileDTO } from '@/lib/serialize'
import { deriveReplayScript } from '@/lib/replay'

export const dynamic = 'force-dynamic'

/** Room codes are exactly ROOM_CODE_LENGTH chars from ROOM_CODE_ALPHABET. */
const CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`)

/**
 * GET /api/rooms/[code]/replay — a deterministic, timed replay script derived
 * from persisted data ONLY (lots + bids + participants + rule profile).
 *
 * Works for any room that has data — COMPLETED, CLOSED, even LIVE/LOBBY:
 * a room with 0 lots returns ok with `steps: []` and the frontend shows its
 * own empty state. Unknown or malformed codes → 404 (no room can exist with
 * a code outside the alphabet).
 *
 * Query plan: one room query (ruleProfile + active participants + lots with
 * bids included), then franchises + players in parallel — no per-lot queries.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const roomCode = (code ?? '').toUpperCase().slice(0, ROOM_CODE_LENGTH)
  if (!CODE_PATTERN.test(roomCode)) {
    return fail('NOT_FOUND', 'Room not found — check the code', 404)
  }

  const room = await db.room.findUnique({
    where: { code: roomCode },
    include: {
      ruleProfile: true,
      participants: true,
      lots: {
        orderBy: [{ seq: 'asc' }],
        include: { bids: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } },
      },
    },
  })
  if (!room) {
    return fail('NOT_FOUND', 'Room not found — check the code', 404)
  }

  // Franchise ids frozen on the room (ordered); players referenced by lots.
  // No Prisma relation from lot/squad to Player — fetch rows and map by id,
  // exactly like the results page does.
  let franchiseIds: string[] = []
  try {
    const parsed = JSON.parse(room.franchiseIdsJson) as unknown
    if (Array.isArray(parsed)) franchiseIds = parsed.filter((v): v is string => typeof v === 'string')
  } catch {
    franchiseIds = []
  }
  const playerIds = [...new Set(room.lots.map((lot) => lot.playerId))]

  const [franchiseRows, playerRows] = await Promise.all([
    franchiseIds.length ? db.franchise.findMany({ where: { id: { in: franchiseIds } } }) : [],
    playerIds.length ? db.player.findMany({ where: { id: { in: playerIds } } }) : [],
  ])
  const franchisesById = Object.fromEntries(franchiseRows.map((f) => [f.id, toFranchiseDTO(f)]))
  const playersById = Object.fromEntries(playerRows.map((p) => [p.id, toPlayerDTO(p)]))

  const replay = deriveReplayScript({
    room,
    lots: room.lots,
    participants: room.participants,
    playersById,
    franchisesById,
    ruleProfile: toRuleProfileDTO(room.ruleProfile),
  })

  return ok({ replay })
}
