import 'server-only'
import { randomBytes } from 'crypto'
import { db } from '@/lib/db'
import { sha256 } from '@/lib/session'
import { SOCKET_TICKET_TTL_MS } from '@shared/constants'

/**
 * Short-lived bearer tickets for socket authentication. The browser fetches a
 * ticket over HTTP (carrying the httpOnly session cookie) and presents it in
 * the socket handshake; the engine verifies it against the DB by hash.
 */
export async function issueSocketTicket(sessionId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await db.socketTicket.create({
    data: {
      tokenHash: sha256(token),
      sessionId,
      expiresAt: new Date(Date.now() + SOCKET_TICKET_TTL_MS),
    },
  })
  return token
}
