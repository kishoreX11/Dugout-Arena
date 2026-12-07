import { NextRequest } from 'next/server'
import { ok, fail, zodFail } from '@/lib/api'
import { findSession, identityFor } from '@/lib/session'
import { loginUser } from '@/lib/auth'
import { loginSchema } from '@shared/validation'
import { RATE_LIMITS } from '@shared/constants'
import { checkRate } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'
  if (!checkRate(`auth:login:${ip}`, RATE_LIMITS.authPerMinute, 60_000)) {
    return fail('RATE_LIMITED', 'Too many attempts — try again in a minute', 429)
  }

  const session = await findSession()
  if (!session) return fail('NO_SESSION', 'No session — refresh and try again', 401)

  const body = await req.json().catch(() => null)
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) return zodFail(parsed.error)

  const result = await loginUser(parsed.data.email, parsed.data.password, session)
  if (!result.ok) return fail('BAD_CREDENTIALS', result.message, 401)

  const identity = await identityFor(session)
  return ok(identity)
}
