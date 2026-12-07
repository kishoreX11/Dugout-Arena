import type { Metadata } from 'next'
import { db } from '@/lib/db'
import { toPlayerDTO, toFranchiseDTO } from '@/lib/serialize'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { SampleDataNote } from '@/components/ui-bits'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PlayersBrowser } from '@/components/marketing/players-browser'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'The player pool',
  description:
    'Browse 460+ cricketers in the Dugout Arena IPL catalog — marquee stars, capped internationals and uncapped talents across IPL 2008–2025.',
}

export default async function PlayersPage() {
  const [players, franchises] = await Promise.all([
    db.player.findMany({ include: { set: true } }),
    db.franchise.findMany({ orderBy: { order: 'asc' } }),
  ])

  return (
    <>
      <SiteNav />
      <main id="main">
        <header className="floodlight border-b border-border/70">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
            <p className="eyebrow text-primary">Catalog</p>
            <h1 className="mt-4 max-w-2xl font-display text-4xl font-bold tracking-tight text-balance sm:text-5xl">
              The player pool
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg text-pretty">
              Over 460 cricketers across IPL 2008–2025 — marquee superstars to domestic talents,
              India-qualified and overseas. Scout the field before your table opens the bidding.
            </p>

            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3">
              {franchises.map((f) => (
                <li key={f.id} className="flex items-center gap-2">
                  <FranchiseCrest franchise={toFranchiseDTO(f)} size="sm" />
                  <span className="text-sm font-medium text-muted-foreground">{f.name}</span>
                </li>
              ))}
            </ul>

            <SampleDataNote className="mt-6" />
          </div>
        </header>

        <PlayersBrowser players={players.map(toPlayerDTO)} />
      </main>
      <SiteFooter />
    </>
  )
}
