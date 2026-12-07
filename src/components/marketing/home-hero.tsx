'use client'

import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, Gavel, Ticket } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { HeroRise } from '@/components/marketing/motion-bits'

const STATS: { value: string; label: string }[] = [
  { value: '87', label: 'Players in the catalog' },
  { value: '8', label: 'Original franchises' },
  { value: '2', label: 'Auction formats' },
  { value: '∞', label: 'Rooms, any night' },
]

export function HomeHero() {
  return (
    <section className="relative flex min-h-[88svh] items-center overflow-hidden" aria-label="Dugout Arena introduction">
      {/* Backdrop */}
      <div className="absolute inset-0" aria-hidden="true">
        <Image
          src="/images/hero-stadium.jpg"
          alt="Floodlit cricket stadium at night with packed stands glowing under the lights"
          fill
          priority
          quality={95}
          sizes="100vw"
          className="object-cover object-center"
        />
        {/* left vignette + bottom darkening so the copy always pops while keeping the stadium crisp */}
        <div className="absolute inset-0 floodlight" />
        <div className="absolute inset-0 bg-gradient-to-r from-background/90 via-background/45 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/35 to-transparent" />
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-background/75 to-transparent" />
      </div>

      {/* Copy */}
      <div className="relative mx-auto w-full max-w-7xl px-4 py-24 sm:px-6">
        <div className="max-w-2xl space-y-6">
          <HeroRise>
            <p className="eyebrow text-primary">The cricket auction arena</p>
          </HeroRise>

          <HeroRise delay={0.08}>
            <h1 className="font-display text-5xl font-bold leading-[1.04] tracking-tight text-balance sm:text-6xl lg:text-7xl">
              Build your dynasty under the hammer.
            </h1>
          </HeroRise>

          <HeroRise delay={0.16}>
            <p className="max-w-xl text-base text-muted-foreground sm:text-lg text-pretty">
              Dugout Arena is an original cricket auction game where you and your friends draft
              franchises with live, server-verified bidding. Everyone gets a play-money purse —
              the only thing at stake is bragging rights.
            </p>
          </HeroRise>

          <HeroRise delay={0.24}>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button asChild size="lg" className="cta-glow h-12 px-7 text-base font-semibold">
                <Link href="/create">
                  <Gavel className="size-5" aria-hidden="true" />
                  Create an auction
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-7 text-base">
                <Link href="/play#join">
                  <Ticket className="size-5" aria-hidden="true" />
                  Join with a code
                </Link>
              </Button>
              <Button asChild size="lg" variant="ghost" className="h-12 text-base text-muted-foreground hover:text-foreground">
                <Link href="/auctions">
                  Browse public auctions
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </HeroRise>
        </div>
      </div>

      {/* Catalog stats strip */}
      <div className="absolute inset-x-0 bottom-0 border-t border-foreground/10 bg-background/35 backdrop-blur-[2px]">
        <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-3 px-4 py-4 sm:px-6 md:grid-cols-4 md:divide-x md:divide-foreground/10">
          {STATS.map((s) => (
            <div key={s.label} className="flex flex-col items-center justify-center gap-1 text-center md:px-6 md:first:pl-0">
              <dd className="order-first font-display text-xl font-bold tnum text-foreground sm:text-2xl">
                {s.value}
              </dd>
              <dt className="font-condensed text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground">
                {s.label}
              </dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
