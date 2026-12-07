'use client'

import {
  BarChart3,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { SectionHeading } from '@/components/ui-bits'
import { FadeIn } from '@/components/marketing/motion-bits'

interface Feature {
  icon: LucideIcon
  title: string
  body: string
}

const FEATURES: Feature[] = [
  {
    icon: Zap,
    title: 'Server-verified live bidding',
    body: 'Bids land in milliseconds and are settled by an authoritative engine — no refresh wars, no disputed winners.',
  },
  {
    icon: ShieldCheck,
    title: 'Authoritative purses & squads',
    body: 'Every bid is checked against your purse, squad space and overseas cap before the table ever sees it.',
  },
  {
    icon: Users,
    title: 'Spectator mode',
    body: 'Friends who arrive late can watch the auction unfold live — cheering, groaning and table chat included.',
  },
  {
    icon: RefreshCw,
    title: 'Reconnect-safe',
    body: 'Drop your connection mid-bidding war? Rejoin and the room state is exactly where you left it.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Configurable rule profiles',
    body: 'Purse sizes, squad limits, bid timers and nomination windows — tune the arena to your table.',
  },
  {
    icon: BarChart3,
    title: 'Results & squad comparison',
    body: 'When the hammer settles, compare squads, spending and steals with the full room timeline.',
  },
]

export function FeaturesGrid() {
  return (
    <section className="border-t border-border/70 py-16 sm:py-24" aria-label="Platform features">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <FadeIn>
          <SectionHeading
            eyebrow="Under the hood"
            title="A quiet engine for loud auctions"
            description="The fun part is shouting at your friends. The boring, important parts are handled."
          />
        </FadeIn>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <FadeIn key={f.title} delay={i * 0.04} className="h-full">
              <li className="card-lift h-full rounded-xl border bg-card p-5 hover:border-primary/40 hover:shadow-md hover:shadow-black/15">
                <div className="space-y-3">
                  <span
                    className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-surface-raised text-primary"
                    aria-hidden="true"
                  >
                    <f.icon className="size-4.5" />
                  </span>
                  <div className="space-y-1.5">
                    <h3 className="font-display text-base font-semibold tracking-tight">{f.title}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{f.body}</p>
                  </div>
                </div>
              </li>
            </FadeIn>
          ))}
        </ul>
      </div>
    </section>
  )
}
