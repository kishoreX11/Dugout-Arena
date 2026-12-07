import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { fail, ok, zodFail } from '@/lib/api'
import { isAdmin } from '@/lib/admin'

export const dynamic = 'force-dynamic'

const actionSchema = z.object({
  action: z.enum(['resolve', 'dismiss']),
})

/**
 * POST /api/admin/reports/[id] — close a report: 'resolve' marks it handled,
 * 'dismiss' marks it not actionable. Both are terminal statuses (no reopen).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) {
    return fail('UNAUTHORIZED', 'Moderation key required', 401)
  }

  const { id } = await params
  const body = await req.json().catch(() => null)
  const parsed = actionSchema.safeParse(body)
  // (cast: zod v4 issue paths are PropertyKey[] — the helper only reads the first issue)
  if (!parsed.success) return zodFail(parsed.error as unknown as Parameters<typeof zodFail>[0])

  const existing = await db.report.findUnique({ where: { id }, select: { status: true } })
  if (!existing) {
    return fail('NOT_FOUND', 'Report not found', 404)
  }
  if (existing.status !== 'OPEN') {
    return fail('INVALID_STATE', `Report is already ${existing.status.toLowerCase()}`, 409)
  }

  const status = parsed.data.action === 'resolve' ? 'RESOLVED' : 'DISMISSED'
  const updated = await db.report.update({
    where: { id },
    data: { status },
  })

  return ok({ id: updated.id, status: updated.status })
}
