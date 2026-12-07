import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { ok, fail, zodFail } from '@/lib/api'
import { getIdentity, findSession } from '@/lib/session'
import { renameSchema } from '@shared/validation'
import { DISPLAY_NAME_MIN } from '@shared/constants'

export const dynamic = 'force-dynamic'

/** GET /api/session — returns the caller's identity, creating a guest session if needed. */
export async function GET() {
  try {
    const identity = await getIdentity()
    return ok(identity)
  } catch (err) {
    console.error('[API /api/session GET error]', err)
    return fail('INTERNAL', 'Failed to retrieve or create session — please refresh', 500)
  }
}

/** PATCH /api/session — rename (guest name or account display name). */
export async function PATCH(req: NextRequest) {
  try {
    const session = await findSession()
    if (!session) return fail('NO_SESSION', 'No session — refresh and try again', 401)

    const body = await req.json().catch(() => null)
    const parsed = renameSchema.safeParse(body)
    if (!parsed.success) return zodFail(parsed.error)

    const displayName = parsed.data.displayName.trim()
    if (displayName.length < DISPLAY_NAME_MIN) return fail('VALIDATION', 'Name too short', 422)

    if (session.userId) {
      await db.user.update({ where: { id: session.userId }, data: { displayName } })
    } else {
      await db.session.update({ where: { id: session.id }, data: { guestName: displayName } })
    }
    return ok({ displayName })
  } catch (err) {
    console.error('[API /api/session PATCH error]', err)
    return fail('INTERNAL', 'Failed to update display name — please try again', 500)
  }
}
