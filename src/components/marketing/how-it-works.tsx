'use client'

import { Users } from 'lucide-react'
import { SectionHeading } from '@/components/ui-bits'
import { FadeIn } from '@/components/marketing/motion-bits'

const STEPS: { n: string; title: string; body: string }[] = [
  {
    n: '01',
    title: 'Create a room',
    body: 'Spin up an auction in seconds. You get a six-character code and an invite link to drop straight into the group chat.',
  },
  {
    n: '02',
    title: 'Claim a franchise',
    body: 'In the lobby, everyone picks a team from the eight on offer. First come, first served — one franchise per player.',
  },
  {
    n: '03',
    title: 'Outbid the table',
    body: 'Take turns nominating players, raise the paddle, and watch the soft-close countdown. Every bid is verified server-side.',
  },
]

export function HowItWorks() {
  return (
    <section className="floodlight border-y border-border/70 py-16 sm:py-24" aria-label="How Dugout Arena works">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <FadeIn>
          <SectionHeading
            eyebrow="How it works"
            title="From group chat to gavel in three moves"
            align="center"
          />
        </FadeIn>

        <FadeIn delay={0.1}>
          <ol className="relative mx-auto mt-12 grid max-w-5xl gap-10 md:grid-cols-3 md:gap-8">
            {/* connecting line (desktop) */}
            <span
              className="pointer-events-none absolute left-[12%] right-[12%] top-7 hidden h-px bg-line-strong md:block"
              aria-hidden="true"
            />
            {STEPS.map((s) => (
              <li key={s.n} className="relative flex flex-col items-center gap-4 text-center">
                <span
                  className="z-10 inline-flex size-14 items-center justify-center rounded-full border border-border bg-card font-display text-lg font-bold tnum text-primary shadow-sm"
                  aria-hidden="true"
                >
                  {s.n}
                </span>
                <div className="space-y-2">
                  <h3 className="font-display text-lg font-semibold tracking-tight sm:text-xl">{s.title}</h3>
                  <p className="mx-auto max-w-64 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </FadeIn>

        <FadeIn delay={0.15}>
          <p className="mx-auto mt-10 flex max-w-2xl items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            <Users className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Playing with friends is the whole point — a room code or invite link is all they need.
              Guests join in seconds, no signup required.
            </span>
          </p>
        </FadeIn>
      </div>
    </section>
  )
}
