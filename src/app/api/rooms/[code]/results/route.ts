import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { fail, ok } from '@/lib/api'
import { getOrCreateSession } from '@/lib/session'
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@shared/constants'
import { generateRoomResults } from '@/lib/results'

export const dynamic = 'force-dynamic'

const CODE_REGEX = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`)

/**
 * GET /api/rooms/[code]/results — Authoritative auction results, standings, and analytics.
 * Available for completed and live auctions. Survives refresh and server restarts.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  try {
    const rawCode = (await params)?.code ?? ''
    const code = rawCode.trim().toUpperCase()

    if (!code || !CODE_REGEX.test(code)) {
      return fail('INVALID_CODE', `Room code must be a valid ${ROOM_CODE_LENGTH}-character code`, 400)
    }

    const room = await db.room.findUnique({
      where: { code },
      select: { id: true, isPublic: true, status: true, hostSessionId: true },
    })

    if (!room || room.status === 'CLOSED') {
      return fail('NOT_FOUND', 'Room not found or has been closed', 404)
    }

    // Access control for private rooms
    if (!room.isPublic) {
      const session = await getOrCreateSession()
      const isHost = room.hostSessionId === session.id
      const participant = await db.participant.findFirst({
        where: { roomId: room.id, sessionId: session.id },
      })

      // If user has not joined this private room and is not host, verify authorization
      if (!isHost && !participant) {
        // Private room requires membership or host authorization
        return fail('UNAUTHORIZED', 'Access to private room results requires room participation', 403)
      }
    }

    const results = await generateRoomResults(code)
    if (!results) {
      return fail('NOT_FOUND', 'Failed to generate room results', 404)
    }

    return ok(results)
  } catch (err) {
    console.error('[API /api/rooms/[code]/results GET error]', err)
    return fail('INTERNAL', 'Failed to retrieve auction results', 500)
  }
}
