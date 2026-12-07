'use client'

import Link from 'next/link'
import { ArrowRight, Trophy, Zap } from 'lucide-react'
import { SectionHeading } from '@/components/ui-bits'
import { PriceTag } from '@/components/price'
import { FadeIn } from '@/components/marketing/motion-bits'
import { cn } from '@/lib/utils'

interface FormatCardProps {
  name: string
  character: string
  purse: number
  squad: string
  pool: string
  overseas: number
  href: string
  cta: string
  texture: string
  icon: React.ReactNode
  iconClass: string
  delay?: number
}

function FormatCard({
  name,
  character,
  purse,
  squad,
  pool,
  overseas,
  href,
  cta,
  texture,
  icon,
  iconClass,
  delay = 0,
}: FormatCardProps) {
  return (
    <FadeIn delay={delay} className="h-full">
      <Link
        href={href}
        aria-label={`${cta} — ${name}`}
        className="group relative flex h-full flex-col overflow-hidden rounded-2xl border bg-card p-6 transition-all duration-200 hover:-translate-y-1 hover:border-primary/50 hover:shadow-lg hover:shadow-primary/5 sm:p-8"
      >
        <div className={cn('pointer-events-none absolute inset-0', texture)} aria-hidden="true" />

        <div className="relative flex h-full flex-col gap-6">
          <div className="space-y-3">
            <span
              className={cn(
                'inline-flex size-10 items-center justify-center rounded-xl border border-border bg-surface-raised',
                iconClass
              )}
              aria-hidden="true"
            >
              {icon}
            </span>
            <h3 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{name}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{character}</p>
          </div>

          <dl className="grid grid-cols-2 gap-4 border-t border-border/70 pt-5 sm:grid-cols-4">
            <div className="space-y-1">
              <dt className="font-condensed text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground">
                Purse
              </dt>
              <dd>
                <PriceTag lakh={purse} size="sm" />
              </dd>
            </div>
            <div className="space-y-1">
              <dt className="font-condensed text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground">
                Squad
              </dt>
              <dd className="font-display text-sm font-semibold tnum">{squad}</dd>
            </div>
            <div className="space-y-1">
              <dt className="font-condensed text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground">
                Pool
              </dt>
              <dd className="font-display text-sm font-semibold tnum">{pool}</dd>
            </div>
            <div className="space-y-1">
              <dt className="font-condensed text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground">
                Overseas cap
              </dt>
              <dd className="font-display text-sm font-semibold tnum">Max {overseas}</dd>
            </div>
          </dl>

          <p className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
            {cta}
            <ArrowRight
              className="size-4 transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </p>
        </div>
      </Link>
    </FadeIn>
  )
}

export function FormatCards() {
  return (
    <section className="py-16 sm:py-24" aria-label="Auction formats">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <FadeIn>
          <SectionHeading
            eyebrow="Auction formats"
            title="Pick your battlefield"
            description="Two ways to run the table. A full franchise rebuild, or a sharp little squad war that fits inside one evening."
          />
        </FadeIn>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <FormatCard
            name="Mega Auction"
            character="The full franchise rebuild — a ₹90 Cr purse and the whole pool on the table."
            purse={9000}
            squad="8–14"
            pool="Up to 87"
            overseas={6}
            href="/create?format=MEGA"
            cta="Start a Mega auction"
            texture="pitch-stripes"
            icon={<Trophy className="size-5" aria-hidden="true" />}
            iconClass="text-gold"
          />
          <FormatCard
            name="Mini Auction"
            character="Quick-fire squads — a tight purse, a small pool, sharp decisions."
            purse={2400}
            squad="6–8"
            pool="Your call"
            overseas={4}
            href="/create?format=MINI"
            cta="Start a Mini auction"
            texture="dotgrid"
            icon={<Zap className="size-5" aria-hidden="true" />}
            iconClass="text-primary"
            delay={0.1}
          />
        </div>
      </div>
    </section>
  )
}
