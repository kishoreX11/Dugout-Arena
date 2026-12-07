import type { Metadata } from 'next'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { AdminView } from '@/components/support/admin-view'

export const metadata: Metadata = {
  title: 'Admin',
  description: 'Dugout Arena moderation desk — restricted.',
  robots: { index: false, follow: false },
}

export default function AdminPage() {
  return (
    <>
      <SiteNav />
      <main id="main" className="flex-1">
        <AdminView />
      </main>
      <SiteFooter />
    </>
  )
}
