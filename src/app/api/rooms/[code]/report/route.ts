import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { fail, ok, zodFail } from '@/lib/api'
import { getOrCreateSession } from '@/lib/session'
import { checkRate } from '@/lib/rate-limit'
import { reportSchema } from '@shared/validation'
import { RATE_LIMITS, ROOM_CODE_LENGTH, ROOM_EVENTS } from '@shared/constants'

export const dynamic = 'force-dynamic'

/**
 * POST /api/rooms/[code]/report — flag a room for the moderators.
 * Body: { reason } (4–400 chars). Room must exist and not be CLOSED.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params

  const body = await req.json().catch(() => null)
  const parsed = reportSchema.safeParse(body)
  // (cast: zod v4 issue paths are PropertyKey[] — the helper only reads the first issue)
  if (!parsed.success) return zodFail(parsed.error as unknown as Parameters<typeof zodFail>[0])

  const session = await getOrCreateSession()

  const room = await db.room.findUnique({
    where: { code: (code ?? '').toUpperCase().slice(0, ROOM_CODE_LENGTH) },
    select: { id: true, status: true },
  })
  if (!room || room.status === 'CLOSED') {
    return fail('NOT_FOUND', 'Room not found — check the code', 404)
  }

  if (!checkRate(`report:${session.id}`, RATE_LIMITS.reportPerHour, 60 * 60 * 1000)) {
    return fail('RATE_LIMITED', 'You have sent a few reports already — try again later', 429)
  }

  await db.$transaction([
    db.report.create({
      data: { roomId: room.id, reporterSessionId: session.id, reason: parsed.data.reason },
    }),
    db.roomEvent.create({
      data: {
        roomId: room.id,
        type: ROOM_EVENTS.ROOM_REPORTED,
        payloadJson: JSON.stringify({ reason: parsed.data.reason }),
      },
    }),
  ])

  return ok({ reported: true })
}
