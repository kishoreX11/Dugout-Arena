import { db } from '@/lib/db'
import { ok } from '@/lib/api'
import { toFranchiseDTO } from '@/lib/serialize'

export const dynamic = 'force-dynamic'

/** GET /api/franchises — the 8 original franchises available for rooms. */
export async function GET() {
  const franchises = await db.franchise.findMany({ orderBy: { order: 'asc' } })
  return ok({ franchises: franchises.map(toFranchiseDTO) })
}
