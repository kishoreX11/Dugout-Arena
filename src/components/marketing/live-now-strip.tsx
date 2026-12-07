import Link from 'next/link'
import { ArrowRight, Gavel, Radio, Users } from 'lucide-react'
import { db } from '@/lib/db'
import { StatusPill } from '@/components/ui-bits'
import { Button } from '@/components/ui/button'
import { formatPrice } from '@shared/rules'
import type { RoomStatus } from '@shared/types'

/**
 * "Live now" strip — real public rooms with the hammer already falling.
 * Server-rendered per request (the homepage is dynamic when this section
 * has something to show), so the numbers are always server-verified.
 * Quietly absent when nothing is live: the marketing flow stays clean.
 */
export async function LiveNowStrip() {
  const rooms = await db.room.findMany({
    where: { isPublic: true, status: { in: ['LIVE', 'PAUSED'] satisfies RoomStatus[] } },
    include: {
      ruleProfile: true,
      participants: { where: { isActive: true } },
      lots: { select: { status: true } },
    },
    orderBy: { startedAt: 'desc' },
    take: 3,
  })

  if (rooms.length === 0) return null

  const rows = rooms.map((room) => {
    const sold = room.lots.filter((l) => l.status === 'SOLD').length
    const teams = room.participants.filter((p) => p.franchiseId).length
    return { room, sold, teams }
  })

  return (
    <section aria-label="Live auctions right now" className="border-y border-border/70 bg-surface-raised/60">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <p className="eyebrow flex items-center gap-2 text-primary">
              <Radio className="size-3.5 animate-pulse" aria-hidden="true" />
              Live right now
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
              The hammer is already falling
            </h2>
          </div>
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link href="/auctions">
              All public auctions
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {rows.map(({ room, sold, teams }) => (
            <li key={room.id}>
              <Link
                href={`/room/${room.code}`}
                className="card-lift group flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-4 hover:border-primary/50 hover:shadow-md hover:shadow-black/15"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2 py-0.5 font-display text-xs font-semibold tracking-[0.18em] tnum">
                    <Gavel className="size-3 text-gold" aria-hidden="true" />
                    {room.code}
                  </span>
                  <StatusPill status={room.status as RoomStatus} />
                </div>
                <p className="font-display text-base font-semibold leading-snug text-balance group-hover:text-primary transition-colors">
                  {room.name}
                </p>
                <p className="mt-auto flex items-center gap-4 text-xs text-muted-foreground tnum">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="size-3.5" aria-hidden="true" />
                    {teams} {teams === 1 ? 'team' : 'teams'} in
                  </span>
                  <span>{sold} sold</span>
                  <span className="ml-auto font-condensed uppercase tracking-wider text-muted-foreground/80">
                    {room.format === 'MEGA' ? 'Mega' : 'Mini'} · {formatPrice(room.ruleProfile.purse)} purse
                  </span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
