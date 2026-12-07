import { db } from '@/lib/db'
import { fail, ok } from '@/lib/api'
import { isAdmin } from '@/lib/admin'
import type { AuctionFormat, RoomStatus } from '@shared/types'

export const dynamic = 'force-dynamic'

export interface AdminRoomRow {
  code: string
  name: string
  status: RoomStatus
  format: AuctionFormat
  isPublic: boolean
  hostName: string
  participantCount: number
  createdAt: number
  lotCount: number
  soldCount: number
  totalSpend: number // integer lakh
}

/**
 * GET /api/admin/rooms — every room in the building, private ones included.
 * Ordered: LIVE first (fires to put out), then LOBBY, then the rest by recency.
 */
export async function GET() {
  if (!(await isAdmin())) {
    return fail('UNAUTHORIZED', 'Moderation key required', 401)
  }

  const rooms = await db.room.findMany({
    include: {
      ruleProfile: true,
      participants: { where: { isActive: true } },
      lots: { select: { status: true, soldPrice: true } },
    },
    orderBy: { createdAt: 'desc' },
  })

  const priority = (s: string): number => (s === 'LIVE' ? 0 : s === 'LOBBY' ? 1 : 2)
  rooms.sort((a, b) => priority(a.status) - priority(b.status)) // stable: keeps recency inside bands

  const rows: AdminRoomRow[] = rooms.map((room) => {
    const host = room.participants.find((p) => p.role === 'HOST')
    const sold = room.lots.filter((l) => l.status === 'SOLD')
    return {
      code: room.code,
      name: room.name,
      status: room.status as RoomStatus,
      format: room.format as AuctionFormat,
      isPublic: room.isPublic,
      hostName: host?.displayName ?? 'Host',
      participantCount: room.participants.length,
      createdAt: room.createdAt.getTime(),
      lotCount: room.lots.length,
      soldCount: sold.length,
      totalSpend: sold.reduce((sum, l) => sum + (l.soldPrice ?? 0), 0),
    }
  })

  return ok({ rooms: rows })
}
