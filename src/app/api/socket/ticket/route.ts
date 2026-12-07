import { ok } from '@/lib/api'
import { getOrCreateSession } from '@/lib/session'
import { issueSocketTicket } from '@/lib/socket-tickets'

export const dynamic = 'force-dynamic'

/**
 * POST /api/socket/ticket — issues a short-lived bearer ticket that the browser
 * presents in the Socket.IO handshake (auth payload) to the auction engine.
 */
export async function POST() {
  const session = await getOrCreateSession()
  const ticket = await issueSocketTicket(session.id)
  return ok({ ticket })
}
