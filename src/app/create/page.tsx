import type { Metadata } from 'next'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { CreateWizard } from '@/components/flows/create-wizard'
import type { AuctionFormat } from '@shared/types'

export const metadata: Metadata = {
  title: 'Host an auction',
  description:
    'Configure your own cricket auction — Mega or Mini format, 2–8 franchises, purses, bid increments and timers — then invite your friends with a code.',
}

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<{ format?: string }>
}) {
  const sp = await searchParams
  const initialFormat: AuctionFormat = sp.format === 'MINI' ? 'MINI' : 'MEGA'
  return (
    <>
      <SiteNav />
      <main id="main" className="flex-1">
        <CreateWizard initialFormat={initialFormat} />
      </main>
      <SiteFooter />
    </>
  )
}
