import 'server-only'
import { NextResponse } from 'next/server'
import type { ApiResult } from '@shared/types'

export function ok<T>(data: T, status = 200): NextResponse<ApiResult<T>> {
  return NextResponse.json({ ok: true as const, data }, { status })
}

export function fail(code: string, message: string, status = 400): NextResponse<ApiResult<never>> {
  return NextResponse.json({ ok: false as const, error: { code, message } }, { status })
}

export function zodFail(error: { issues: { path: PropertyKey[]; message: string }[] }): NextResponse<ApiResult<never>> {
  const first = error.issues[0]
  const where = first?.path?.length ? `${first.path.join('.')}: ` : ''
  return fail('VALIDATION', `${where}${first?.message ?? 'Invalid input'}`, 422)
}
