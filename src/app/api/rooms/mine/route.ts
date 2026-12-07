import { db } from '@/lib/db'
import { ok } from '@/lib/api'
import { getOrCreateSession } from '@/lib/session'
import { summarizeRoom } from '../_lib/summary'

export const dynamic = 'force-dynamic'

/**
 * GET /api/rooms/mine — every room the current session has EVER been in
 * (host, player or spectator), newest seat first. Survives disconnects:
 * the caller's seat is annotated with `active` (live at the table vs past
 * room), and rejoining through the room page reactivates the same seat.
 * Each item extends the summary with the caller's role and their franchise.
 */
export async function GET() {
  const session = await getOrCreateSession()

  const participations = await db.participant.findMany({
    where: { sessionId: session.id },
    include: {
      room: {
        // ALL participants ever — summarizeRoom keeps live counts
        // isActive-based but derives host name + team count ever-based.
        include: { ruleProfile: true, participants: true },
      },
    },
    orderBy: { joinedAt: 'desc' },
    take: 30,
  })

  const rooms = participations.map((p) => ({
    ...summarizeRoom(p.room),
    role: p.role,
    myFranchiseId: p.franchiseId,
    active: p.isActive,
  }))

  return ok({ rooms })
}
