import 'server-only'
import { createHmac, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'
import { ADMIN_COOKIE } from '@shared/constants'

/**
 * Admin/moderation auth. The key comes from the ADMIN_KEY environment variable
 * (a development fallback is used only outside production). The cookie holds
 * an HMAC signature of the key — never the key itself.
 */
function adminKey(): string {
  return process.env.ADMIN_KEY || 'paddleup-dev-admin'
}

function sign(payload: string): string {
  return createHmac('sha256', adminKey()).update(payload).digest('hex')
}

export function adminCookieValue(): string {
  return `admin:${sign('admin')}`
}

export function isValidAdminCookie(value: string | undefined): boolean {
  if (!value) return false
  const expected = adminCookieValue()
  const a = Buffer.from(value)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function isAdmin(): Promise<boolean> {
  const jar = await cookies()
  return isValidAdminCookie(jar.get(ADMIN_COOKIE)?.value)
}

export function checkAdminKey(key: string): boolean {
  const expected = adminKey()
  const a = Buffer.from(key)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
