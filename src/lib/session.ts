import 'server-only'
import { createHash, randomBytes } from 'crypto'
import { cookies } from 'next/headers'
import { db } from '@/lib/db'
import { GUEST_NAME_ADJECTIVES, GUEST_NAME_NOUNS, SESSION_COOKIE, SESSION_TTL_DAYS } from '@shared/constants'
import type { IdentityDTO } from '@shared/types'

export function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex')
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

export function generateGuestName(): string {
  return `${pick(GUEST_NAME_ADJECTIVES)} ${pick(GUEST_NAME_NOUNS)}`
}

export interface SessionRecord {
  id: string
  userId: string | null
  guestName: string | null
}

/** Look up the current session from the request cookie. Never creates one. */
export async function findSession(): Promise<SessionRecord | null> {
  try {
    const jar = await cookies()
    const raw = jar.get(SESSION_COOKIE)?.value
    if (!raw || typeof raw !== 'string' || raw.length < 16) return null
    const session = await db.session.findUnique({
      where: { tokenHash: sha256(raw) },
      select: { id: true, userId: true, guestName: true, expiresAt: true },
    })
    if (!session || session.expiresAt.getTime() < Date.now()) return null
    return { id: session.id, userId: session.userId, guestName: session.guestName }
  } catch (err) {
    console.error('[Session] Error finding session:', err)
    return null
  }
}

/** Create a brand-new guest session and set the httpOnly cookie. */
export async function createGuestSession(): Promise<SessionRecord> {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000)
  const session = await db.session.create({
    data: { tokenHash: sha256(token), guestName: generateGuestName(), expiresAt },
  })
  try {
    const jar = await cookies()
    jar.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
    })
  } catch (err) {
    // If called in a context where response headers are locked, catch rather than crashing.
    console.warn('[Session] Note: Cookie could not be mutated in current render context:', err)
  }
  return { id: session.id, userId: null, guestName: session.guestName }
}

/** Get the current session, creating a guest session when none exists. */
export async function getOrCreateSession(): Promise<SessionRecord> {
  return (await findSession()) ?? (await createGuestSession())
}

export async function identityFor(session: SessionRecord): Promise<IdentityDTO> {
  if (session.userId) {
    const user = await db.user.findUnique({
      where: { id: session.userId },
      select: { displayName: true, email: true },
    })
    if (user) {
      return {
        sessionId: session.id,
        displayName: user.displayName,
        isGuest: false,
        email: user.email,
      }
    }
  }
  return {
    sessionId: session.id,
    displayName: session.guestName ?? 'Guest',
    isGuest: true,
    email: null,
  }
}

/** Get-or-create + identity DTO in one call for API routes. */
export async function getIdentity(): Promise<IdentityDTO> {
  const session = await getOrCreateSession()
  return identityFor(session)
}
