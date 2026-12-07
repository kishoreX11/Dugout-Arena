import { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { ok } from '@/lib/api'
import { toPlayerDTO } from '@/lib/serialize'
import { ALL_ROLES, type PlayerRole } from '@shared/types'

export const dynamic = 'force-dynamic'

/**
 * GET /api/players — public catalog browser.
 * ?search=&role=BATTER|BOWLER|ALL_ROUNDER|WICKETKEEPER&overseas=1|0&capped=1|0&marquee=1|0&eligible=1|0&set=KEY&sort=rating|base|name&dir=asc|desc
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const search = (sp.get('search') ?? '').trim().toLowerCase().slice(0, 60)
  const roleParam = sp.get('role') ?? ''
  const role = (ALL_ROLES as string[]).includes(roleParam) ? (roleParam as PlayerRole) : null
  const overseas = sp.get('overseas') === '1' ? true : sp.get('overseas') === '0' ? false : null
  const capped = sp.get('capped') === '1' ? true : sp.get('capped') === '0' ? false : null
  const marquee = sp.get('marquee') === '1' ? true : sp.get('marquee') === '0' ? false : null
  const eligible = sp.get('eligible') === '1' ? true : sp.get('eligible') === '0' ? false : null
  const setKey = sp.get('set') ?? null
  const sort = sp.get('sort') ?? 'rating'
  const dir = sp.get('dir') === 'asc' ? 'asc' : 'desc'

  const orderBy: Prisma.PlayerOrderByWithRelationInput =
    sort === 'name' ? { name: dir } : sort === 'base' ? { basePrice: dir } : { rating: dir }

  const players = await db.player.findMany({
    where: {
      ...(role ? { role } : {}),
      ...(overseas === null ? {} : { isOverseas: overseas }),
      ...(capped === null ? {} : { isCapped: capped }),
      ...(marquee === null ? {} : { isMarquee: marquee }),
      ...(eligible === null ? {} : { isAuctionEligible: eligible }),
      ...(setKey ? { set: { key: setKey } } : {}),
      ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
    },
    include: {
      set: true,
    },
    orderBy: [orderBy, { name: 'asc' }],
    take: 500,
  })

  return ok({
    players: players.map((p) => {
      const dto = toPlayerDTO(p)
      if (p.set) {
        dto.playerSetKey = p.set.key
      }
      return dto
    }),
    total: players.length,
  })
}
