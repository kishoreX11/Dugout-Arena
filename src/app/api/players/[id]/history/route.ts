import type { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { fail, ok } from '@/lib/api'
import { toPlayerDTO, toFranchiseDTO } from '@/lib/serialize'
import type { FranchiseDTO } from '@shared/types'

export const dynamic = 'force-dynamic'

/**
 * GET /api/players/[id]/history
 * Real cross-room auction record for one player + historical IPL season stats (2008–2025).
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const player = await db.player.findUnique({
    where: { id },
    include: {
      set: true,
      seasons: { orderBy: { season: 'desc' } },
      franchiseHistories: true,
    },
  })
  if (!player) return fail('NOT_FOUND', 'Player not found', 404)

  const lots = await db.auctionLot.findMany({
    where: { playerId: id },
    include: {
      room: { select: { code: true, name: true, format: true, status: true, createdAt: true, completedAt: true, closedAt: true } },
      bids: { select: { id: true } },
    },
  })

  const asMs = (d: Date | null): number => (d ? d.getTime() : 0)

  const franchiseIds = [...new Set(lots.map((l) => l.soldToFranchiseId).filter((v): v is string => !!v))]
  const franchiseRows = franchiseIds.length
    ? await db.franchise.findMany({ where: { id: { in: franchiseIds } } })
    : []
  const franchiseById = new Map(franchiseRows.map((f) => [f.id, toFranchiseDTO(f)]))

  const entries = lots
    .map((l) => ({
      roomCode: l.room.code,
      roomName: l.room.name,
      format: l.room.format as 'MEGA' | 'MINI',
      roomStatus: l.room.status as string,
      seq: l.seq,
      status: l.status as string,
      soldTo: (l.soldToFranchiseId ? franchiseById.get(l.soldToFranchiseId) ?? null : null) as FranchiseDTO | null,
      price: l.soldPrice,
      bids: l.bids.length,
      dateMs: asMs(l.room.completedAt) || asMs(l.room.closedAt) || asMs(l.room.createdAt),
    }))
    .sort((a, b) => b.dateMs - a.dateMs || a.roomCode.localeCompare(b.roomCode))

  const soldEntries = entries.filter((e) => e.status === 'SOLD' && e.price !== null)
  const totalEarned = soldEntries.reduce((sum, e) => sum + (e.price ?? 0), 0)
  const highest = [...soldEntries].sort((a, b) => (b.price ?? 0) - (a.price ?? 0))[0] ?? null

  const playerDTO = toPlayerDTO(player)
  if (player.set) playerDTO.playerSetKey = player.set.key
  playerDTO.seasons = player.seasons.map((s) => ({
    season: s.season,
    franchiseKey: s.franchiseKey,
    matches: s.matches,
    runs: s.runs,
    battingAverage: s.battingAverage,
    strikeRate: s.strikeRate,
    highestScore: s.highestScore,
    centuries: s.centuries,
    fifties: s.fifties,
    wickets: s.wickets,
    bowlingAverage: s.bowlingAverage,
    economy: s.economy,
    bestBowling: s.bestBowling,
    catches: s.catches,
  }))
  playerDTO.franchiseHistories = player.franchiseHistories.map((fh) => {
    let parsed: number[] = []
    try {
      parsed = JSON.parse(fh.seasonsJson)
    } catch {
      parsed = []
    }
    return {
      franchiseKey: fh.franchiseKey,
      seasons: parsed,
    }
  })

  return ok({
    player: playerDTO,
    record: {
      entries,
      summary: {
        underHammer: entries.length,
        sold: soldEntries.length,
        unsold: entries.length - soldEntries.length,
        highest:
          highest && highest.soldTo
            ? { roomCode: highest.roomCode, roomName: highest.roomName, franchise: highest.soldTo, price: highest.price ?? 0 }
            : null,
        totalEarned,
      },
    },
  })
}
