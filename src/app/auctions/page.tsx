import type { Metadata } from 'next'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { AuctionsBrowser } from '@/components/flows/auctions-browser'

export const metadata: Metadata = {
  title: 'Public auctions',
  description:
    'Browse every public Dugout Arena auction — lobbies waiting for teams, live sales under the hammer, and completed auctions with full results.',
}

export default function AuctionsPage() {
  return (
    <>
      <SiteNav />
      <main id="main" className="flex-1">
        <AuctionsBrowser />
      </main>
      <SiteFooter />
    </>
  )
}
