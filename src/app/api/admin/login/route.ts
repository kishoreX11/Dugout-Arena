import { NextRequest, NextResponse } from 'next/server'
import { fail, zodFail } from '@/lib/api'
import { checkRate } from '@/lib/rate-limit'
import { adminCookieValue, checkAdminKey } from '@/lib/admin'
import { adminLoginSchema } from '@shared/validation'
import { ADMIN_COOKIE } from '@shared/constants'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/login — exchange the moderation key for a signed, httpOnly
 * admin cookie (an HMAC of the key — the key itself never leaves the server).
 * Rate-limited 10/min per IP to make brute force impractical.
 */
export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'
  if (!checkRate(`admin:login:${ip}`, 10, 60_000)) {
    return fail('RATE_LIMITED', 'Too many attempts — wait a minute before trying again', 429)
  }

  const body = await req.json().catch(() => null)
  const parsed = adminLoginSchema.safeParse(body)
  // (cast: zod v4 issue paths are PropertyKey[] — the helper only reads the first issue)
  if (!parsed.success) return zodFail(parsed.error as unknown as Parameters<typeof zodFail>[0])

  if (!checkAdminKey(parsed.data.key)) {
    return fail('BAD_KEY', 'That key does not unlock the moderation desk', 401)
  }

  const res: NextResponse = NextResponse.json(
    { ok: true as const, data: { unlocked: true } },
    { status: 200 }
  )
  res.cookies.set(ADMIN_COOKIE, adminCookieValue(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 12 * 60 * 60, // 12 hours
  })
  return res
}
