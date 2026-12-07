import 'server-only'
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { db } from '@/lib/db'
import type { SessionRecord } from '@/lib/session'

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const candidate = scryptSync(password, salt, 64)
  const expected = Buffer.from(hash, 'hex')
  if (candidate.length !== expected.length) return false
  return timingSafeEqual(candidate, expected)
}

export async function registerUser(email: string, password: string, displayName: string, session: SessionRecord): Promise<{ ok: true } | { ok: false; message: string }> {
  const existing = await db.user.findUnique({ where: { email } })
  if (existing) return { ok: false, message: 'An account with this email already exists' }

  const user = await db.user.create({
    data: { email, passwordHash: hashPassword(password), displayName },
  })

  // Bind the CURRENT session to the new account — the visitor keeps their
  // cookie, room history and team assignments.
  await db.session.update({
    where: { id: session.id },
    data: { userId: user.id },
  })
  return { ok: true }
}

export async function loginUser(email: string, password: string, session: SessionRecord): Promise<{ ok: true } | { ok: false; message: string }> {
  const user = await db.user.findUnique({ where: { email } })
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return { ok: false, message: 'Incorrect email or password' }
  }
  await db.session.update({
    where: { id: session.id },
    data: { userId: user.id },
  })
  return { ok: true }
}

export async function logoutUser(session: SessionRecord): Promise<void> {
  await db.session.update({
    where: { id: session.id },
    data: { userId: null, guestName: null },
  })
}
