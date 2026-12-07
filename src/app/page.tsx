import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { HomeHero } from '@/components/marketing/home-hero'
import { LiveNowStrip } from '@/components/marketing/live-now-strip'
import { FormatCards } from '@/components/marketing/format-cards'
import { HowItWorks } from '@/components/marketing/how-it-works'
import { RoomPreview } from '@/components/marketing/room-preview'
import { FeaturesGrid } from '@/components/marketing/features-grid'
import { CtaBand } from '@/components/marketing/cta-band'

// Live-now strip reads the DB — render per request, never a stale build.
export const dynamic = 'force-dynamic'

export default function Home() {
  return (
    <>
      <SiteNav />
      <main id="main">
        <HomeHero />
        <LiveNowStrip />
        <FormatCards />
        <HowItWorks />
        <RoomPreview />
        <FeaturesGrid />
        <CtaBand />
      </main>
      <SiteFooter />
    </>
  )
}
