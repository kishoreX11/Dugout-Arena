import { NextResponse } from 'next/server'
import { ADMIN_COOKIE } from '@shared/constants'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/logout — clear the admin cookie. Always succeeds; an empty
 * cookie with maxAge 0 is deleted by the browser regardless of prior state.
 */
export async function POST() {
  const res: NextResponse = NextResponse.json(
    { ok: true as const, data: { unlocked: false } },
    { status: 200 }
  )
  res.cookies.set(ADMIN_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
  return res
}
