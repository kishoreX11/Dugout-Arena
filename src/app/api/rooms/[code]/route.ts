import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { fail, ok } from '@/lib/api'
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@shared/constants'
import { summarizeRoom } from '../_lib/summary'

export const dynamic = 'force-dynamic'

const CODE_REGEX = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`)

/**
 * GET /api/rooms/[code] — a single room's summary. Works for private rooms
 * too (the pre-join preview needs it); exposes only non-sensitive fields.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  try {
    const rawCode = (await params)?.code ?? ''
    const code = rawCode.trim().toUpperCase()

    if (!code || !CODE_REGEX.test(code)) {
      return fail('INVALID_CODE', `Room code must be a valid ${ROOM_CODE_LENGTH}-character code`, 400)
    }

    // ALL participants ever — summarizeRoom keeps live counts isActive-based
    // but derives the host name and claimed-team count ever-based (a host who
    // closed their tabs is still the host; a claimed franchise stays claimed).
    const room = await db.room.findUnique({
      where: { code },
      include: { ruleProfile: true, participants: true },
    })

    if (!room || room.status === 'CLOSED') {
      return fail('NOT_FOUND', 'Room not found or has been closed — check the code', 404)
    }

    return ok({ room: summarizeRoom(room) })
  } catch (err) {
    console.error('[API /api/rooms/[code] GET error]', err)
    return fail('INTERNAL', 'Failed to retrieve room details', 500)
  }
}
