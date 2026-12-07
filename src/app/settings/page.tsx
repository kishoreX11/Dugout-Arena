import type { Metadata } from 'next'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { SettingsView } from '@/components/support/settings-view'

export const metadata: Metadata = {
  title: 'Settings',
  description:
    'Tune Dugout Arena to your taste — day or night match, room sounds, chat defaults, motion and your account.',
}

export default function SettingsPage() {
  return (
    <>
      <SiteNav />
      <main id="main" className="flex-1">
        <SettingsView />
      </main>
      <SiteFooter />
    </>
  )
}
