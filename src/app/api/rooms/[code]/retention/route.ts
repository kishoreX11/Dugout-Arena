import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { fail, ok, zodFail } from '@/lib/api'
import { getOrCreateSession } from '@/lib/session'
import {
  getRoomRetentionState,
  setFranchiseRetentions,
  finalizeRoomRetentions,
  applyPresetRetentions,
} from '@/lib/retention-service'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const retentionSubmissionSchema = z.object({
  franchiseId: z.string().min(1),
  retentions: z.array(
    z.object({
      playerId: z.string().min(1),
      price: z.number().int().min(0).optional(),
      isUncapped: z.boolean().optional(),
    })
  ),
})

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params
  const room = await db.room.findUnique({
    where: { code: code.toUpperCase() },
    select: { id: true },
  })
  if (!room) return fail('NOT_FOUND', 'Room not found', 404)

  const state = await getRoomRetentionState(room.id)
  return ok(state)
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const session = await getOrCreateSession()
  const { code } = await params
  const room = await db.room.findUnique({
    where: { code: code.toUpperCase() },
  })
  if (!room) return fail('NOT_FOUND', 'Room not found', 404)

  const participant = await db.participant.findUnique({
    where: { roomId_sessionId: { roomId: room.id, sessionId: session.id } },
  })
  if (!participant) return fail('FORBIDDEN', 'You are not in this room', 403)

  const body = await req.json().catch(() => null)
  if (!body) return fail('INVALID_PAYLOAD', 'Invalid request body', 400)

  // Check for preset action
  if (body.action === 'apply_preset') {
    if (participant.role !== 'HOST') return fail('FORBIDDEN', 'Only host can apply preset retentions', 403)
    try {
      const state = await applyPresetRetentions(room.id)
      return ok(state)
    } catch (e: any) {
      return fail('ERROR', e.message, 400)
    }
  }

  // Check for finalize action
  if (body.action === 'finalize') {
    if (participant.role !== 'HOST') return fail('FORBIDDEN', 'Only host can finalize retentions', 403)
    try {
      const state = await finalizeRoomRetentions(room.id)
      return ok(state)
    } catch (e: any) {
      return fail('ERROR', e.message, 400)
    }
  }

  // Regular franchise retention set
  const parsed = retentionSubmissionSchema.safeParse(body)
  if (!parsed.success) return zodFail(parsed.error)

  const isHost = participant.role === 'HOST'
  const isClaimant = participant.franchiseId === parsed.data.franchiseId
  if (!isHost && !isClaimant) {
    return fail('FORBIDDEN', 'You can only configure retention for your claimed franchise', 403)
  }

  try {
    const state = await setFranchiseRetentions(
      room.id,
      parsed.data.franchiseId,
      parsed.data.retentions
    )
    return ok(state)
  } catch (e: any) {
    return fail('VALIDATION_ERROR', e.message, 422)
  }
}
