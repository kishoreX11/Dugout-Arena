import { db } from '@/lib/db'
import { fail, ok } from '@/lib/api'
import { isAdmin } from '@/lib/admin'

export const dynamic = 'force-dynamic'

export interface AdminReportRow {
  id: string
  roomCode: string
  roomName: string
  reporterSessionId: string
  reason: string
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED'
  createdAt: number
}

/**
 * GET /api/admin/reports — the moderation queue. Only the reporter's session id
 * is exposed (never names/emails); open reports first, newest first.
 */
export async function GET() {
  if (!(await isAdmin())) {
    return fail('UNAUTHORIZED', 'Moderation key required', 401)
  }

  const reports = await db.report.findMany({
    include: { room: { select: { code: true, name: true, status: true } } },
    orderBy: { createdAt: 'desc' },
  })

  // Open items on top; recency order preserved inside each band.
  reports.sort((a, b) => Number(a.status !== 'OPEN') - Number(b.status !== 'OPEN'))

  const rows: AdminReportRow[] = reports.map((r) => ({
    id: r.id,
    roomCode: r.room.code,
    roomName: r.room.name,
    reporterSessionId: r.reporterSessionId,
    reason: r.reason,
    status: r.status as AdminReportRow['status'],
    createdAt: r.createdAt.getTime(),
  }))

  return ok({ reports: rows })
}
