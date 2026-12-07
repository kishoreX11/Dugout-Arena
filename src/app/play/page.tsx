import type { Metadata } from 'next'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { PlayHub } from '@/components/flows/play-hub'

export const metadata: Metadata = {
  title: 'Play — create or join an auction',
  description:
    "Join a friends' auction with a six-character code, host your own mega or mini auction, or pick up one of your rooms where you left off.",
}

export default function PlayPage() {
  return (
    <>
      <SiteNav />
      <main id="main" className="flex-1">
        <PlayHub />
      </main>
      <SiteFooter />
    </>
  )
}
