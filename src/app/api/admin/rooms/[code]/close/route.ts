import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { fail, ok } from '@/lib/api'
import { isAdmin } from '@/lib/admin'
import { ROOM_EVENTS, ROOM_CODE_LENGTH } from '@shared/constants'

export const dynamic = 'force-dynamic'

const CLOSABLE_STATUSES = new Set(['LOBBY', 'LIVE', 'PAUSED'])

/**
 * POST /api/admin/rooms/[code]/close — moderator force-close. Marks the room
 * CLOSED + closedAt and appends a ROOM_CLOSED RoomEvent with {by:'admin'}.
 * The engine's periodic status sweep notices the status change, broadcasts
 * `room:closed` to any connected sockets and unloads its runtime — no engine
 * coordination needed here. Squad/history data is kept.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  if (!(await isAdmin())) {
    return fail('UNAUTHORIZED', 'Moderation key required', 401)
  }

  const { code } = await params
  const roomCode = (code ?? '').toUpperCase().slice(0, ROOM_CODE_LENGTH)
  const room = await db.room.findUnique({ where: { code: roomCode }, select: { id: true, status: true } })
  if (!room) {
    return fail('NOT_FOUND', 'Room not found — it may already be gone', 404)
  }
  if (!CLOSABLE_STATUSES.has(room.status)) {
    return fail('INVALID_STATE', `Room is ${room.status.toLowerCase()} — nothing left to close`, 409)
  }

  await db.$transaction([
    db.room.update({
      where: { id: room.id },
      data: { status: 'CLOSED', closedAt: new Date(), phase: null, currentLotId: null, currentDeadline: null },
    }),
    db.roomEvent.create({
      data: {
        roomId: room.id,
        type: ROOM_EVENTS.ROOM_CLOSED,
        payloadJson: JSON.stringify({ by: 'admin', from: room.status }),
      },
    }),
  ])

  return ok({ code: roomCode, status: 'CLOSED' })
}
