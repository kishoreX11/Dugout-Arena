'use client'

import { Gavel } from 'lucide-react'
import { SectionHeading, StatusPill, RoleBadge } from '@/components/ui-bits'
import { PlayerAvatar } from '@/components/player-avatar'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PriceTag } from '@/components/price'
import { FadeIn } from '@/components/marketing/motion-bits'
import { cn } from '@/lib/utils'

/* Static showcase data — mirrors the seeded catalog and the Mega rule profile. */
const SPOTLIGHT = {
  name: 'Aarav Rane',
  role: 'BATTER' as const,
  marquee: true,
  battingStyle: 'Right-hand bat',
  basePrice: 200, // ₹2 Cr in lakh
}

const CURRENT_BID = 460 // ₹4.6 Cr
const NEXT_BID = 510 // ₹5.1 Cr — tier above ₹3 Cr adds ₹50 L
const LOT = 'Lot 14 of 87'

const TEAMS = [
  {
    franchise: { name: 'Nagpur Ninjas', shortName: 'NGP', primaryColor: '#E23D3D', secondaryColor: '#231010' },
    remaining: 4350, // ₹43.5 Cr
    signed: '4 of 14',
    highestBidder: true,
  },
  {
    franchise: { name: 'Indore Invincibles', shortName: 'INV', primaryColor: '#E8B84B', secondaryColor: '#221A08' },
    remaining: 6120, // ₹61.2 Cr
    signed: '5 of 14',
  },
  {
    franchise: { name: 'Kochi Krakens', shortName: 'KCH', primaryColor: '#9A5BD9', secondaryColor: '#1A1124' },
    remaining: 5700, // ₹57 Cr
    signed: '3 of 14',
  },
  {
    franchise: { name: 'Guwahati Gryphons', shortName: 'GWQ', primaryColor: '#F07A2B', secondaryColor: '#241308' },
    remaining: 6850, // ₹68.5 Cr
    signed: '4 of 14',
  },
]

/** Static countdown ring — 7 of 14 bid seconds left. */
function CountdownRing() {
  const r = 27
  const c = 2 * Math.PI * r
  return (
    <span className="relative inline-flex size-16 shrink-0 items-center justify-center" role="img" aria-label="7 seconds remaining">
      <svg viewBox="0 0 64 64" className="size-16 -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="5" className="stroke-border" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c / 2}
          className="stroke-primary"
        />
      </svg>
      <span className="absolute font-display text-base font-bold tnum countdown-pulse">0:07</span>
    </span>
  )
}

export function RoomPreview() {
  return (
    <section className="py-16 sm:py-24" aria-label="Live auction room preview">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <FadeIn>
          <SectionHeading
            eyebrow="Preview — the live auction room"
            title="Where the hammer drops"
            description="A Mega auction room, mid-battle. This is the exact view every table gets — spotlight, bidding war, and every purse on one screen."
          />
        </FadeIn>

        <FadeIn delay={0.1}>
          <div className="mt-10 overflow-hidden rounded-2xl border bg-card shadow-2xl shadow-black/30">
            {/* Room header */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border/70 bg-surface-raised/60 px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <p className="truncate font-display text-base font-semibold sm:text-lg">Friday Night Mega</p>
                <StatusPill status="LIVE" />
              </div>
              <p className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground tnum">
                {LOT}
              </p>
            </div>

            <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)]">
              {/* Zone 1 — player spotlight */}
              <div className="flex flex-col justify-center gap-4 border-b border-border/70 p-5 sm:p-6 lg:border-b-0 lg:border-r">
                <p className="eyebrow text-muted-foreground">Under the hammer</p>
                <div className="flex items-center gap-4">
                  <PlayerAvatar name={SPOTLIGHT.name} role={SPOTLIGHT.role} marquee size="lg" />
                  <div className="min-w-0 space-y-1.5">
                    <p className="truncate font-display text-xl font-semibold tracking-tight">{SPOTLIGHT.name}</p>
                    <div className="flex items-center gap-2">
                      <RoleBadge role={SPOTLIGHT.role} />
                      <span className="text-xs text-muted-foreground">{SPOTLIGHT.battingStyle}</span>
                    </div>
                  </div>
                </div>
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="font-condensed text-xs uppercase tracking-[0.14em]">Base</span>
                  <PriceTag lakh={SPOTLIGHT.basePrice} size="sm" />
                </p>
              </div>

              {/* Zone 2 — the bidding war */}
              <div className="flex flex-col items-center justify-center gap-5 border-b border-border/70 p-5 text-center sm:p-6 lg:border-b-0">
                <p className="eyebrow text-primary">Current bid</p>
                <PriceTag lakh={CURRENT_BID} size="display" className="text-5xl font-bold sm:text-6xl" />
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <FranchiseCrest
                    franchise={TEAMS[0].franchise}
                    size="sm"
                  />
                  Nagpur Ninjas hold the paddle
                </p>
                <div className="flex flex-wrap items-center justify-center gap-5">
                  <CountdownRing />
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled
                      aria-label="Bid ₹5.1 Cr — disabled in this preview"
                      className="inline-flex h-12 items-center justify-center gap-2.5 rounded-lg bg-primary px-7 font-display text-lg font-bold text-primary-foreground opacity-70"
                    >
                      <Gavel className="size-5" aria-hidden="true" />
                      Bid <PriceTag lakh={NEXT_BID} size="lg" className="text-primary-foreground" />
                    </button>
                    <p className="text-xs text-muted-foreground">Preview — bidding wakes up in a real room.</p>
                  </div>
                </div>
              </div>

              {/* Zone 3 — the table */}
              <div className="p-5 sm:p-6 lg:border-l lg:border-border/70">
                <p className="eyebrow mb-4 text-muted-foreground">Purses left</p>
                <ul className="space-y-1.5">
                  {TEAMS.map(({ franchise, remaining, signed, highestBidder }) => (
                    <li
                      key={franchise.shortName}
                      className={cn(
                        'flex items-center gap-2.5 rounded-lg px-2 py-1.5',
                        highestBidder && 'border border-primary/30 bg-primary/5'
                      )}
                    >
                      <FranchiseCrest franchise={franchise} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{franchise.name}</span>
                      <span className="text-[0.6875rem] text-muted-foreground tnum">{signed}</span>
                      <PriceTag
                        lakh={remaining}
                        compact
                        size="sm"
                        className={cn('w-16 text-right', highestBidder && 'text-primary')}
                      />
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                  Squads and purses update the instant the gavel falls — validated on the server, not in someone&apos;s browser.
                </p>
              </div>
            </div>
          </div>
        </FadeIn>
      </div>
    </section>
  )
}
