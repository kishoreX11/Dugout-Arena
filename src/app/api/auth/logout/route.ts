import { ok, fail } from '@/lib/api'
import { findSession, identityFor } from '@/lib/session'
import { logoutUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function POST() {
  const session = await findSession()
  if (!session) return ok({ signedOut: true })
  await logoutUser(session)
  const identity = await identityFor(session)
  return ok(identity)
}
