'use client'

import Link from 'next/link'
import { Gavel, Ticket } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FadeIn } from '@/components/marketing/motion-bits'

export function CtaBand() {
  return (
    <section className="pitch-stripes floodlight border-t border-border/70" aria-label="Get started">
      <div className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6 sm:py-28">
        <FadeIn>
          <div className="mx-auto max-w-2xl space-y-5">
            <h2 className="font-display text-3xl font-bold tracking-tight text-balance sm:text-5xl">
              Ready when your friends are.
            </h2>
            <p className="text-base text-muted-foreground sm:text-lg text-pretty">
              One code, eight franchises, one hammer. Set the room up before the kettle boils.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button asChild size="lg" className="h-12 px-7 text-base font-semibold">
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
            </div>
          </div>
        </FadeIn>
      </div>
    </section>
  )
}
