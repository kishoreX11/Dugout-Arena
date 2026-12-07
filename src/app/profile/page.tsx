import type { Metadata } from 'next'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { ProfileView } from '@/components/support/profile-view'

export const metadata: Metadata = {
  title: 'Profile',
  description:
    'Your Dugout Arena identity and auction history — rooms you hosted, joined or spectated, lobby to podium.',
}

export default function ProfilePage() {
  return (
    <>
      <SiteNav />
      <main id="main" className="flex-1">
        <ProfileView />
      </main>
      <SiteFooter />
    </>
  )
}
