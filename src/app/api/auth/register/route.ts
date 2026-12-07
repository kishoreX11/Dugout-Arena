import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, zodFail } from '@/lib/api'
import { findSession, identityFor } from '@/lib/session'
import { registerUser } from '@/lib/auth'
import { registerSchema } from '@shared/validation'
import { RATE_LIMITS } from '@shared/constants'
import { checkRate } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'
  if (!checkRate(`auth:register:${ip}`, RATE_LIMITS.authPerMinute, 60_000)) {
    return fail('RATE_LIMITED', 'Too many attempts — try again in a minute', 429)
  }

  const session = await findSession()
  if (!session) return fail('NO_SESSION', 'No session — refresh and try again', 401)

  const body = await req.json().catch(() => null)
  const parsed = registerSchema.safeParse(body)
  if (!parsed.success) return zodFail(parsed.error)

  const { email, password, displayName } = parsed.data
  const name = displayName ?? session.guestName ?? 'Player'

  const result = await registerUser(email, password, name, session)
  if (!result.ok) return fail('EMAIL_TAKEN', result.message, 409)

  const identity = await identityFor(session)
  return ok(identity)
}
