'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Gavel, Scale, ShieldQuestion } from 'lucide-react'
import { BrandLockup } from '@/components/brand'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const LEGAL = {
  privacy: {
    title: 'Privacy at a glance',
    body: [
      'Dugout Arena issues you an anonymous session cookie so your guest name, rooms, teams and bids survive refreshes and reconnects. That cookie contains a random token only — not your identity.',
      'Optional accounts store your email address (lowercased), a scrypt password hash and your display name. No payment data is collected, and no third-party trackers run on this site.',
      'Rooms you host are visible in public listings only if you mark them public. Anyone with the room code can join a public room while it is in the lobby; private rooms require the code or invite link.',
      'To have your data removed, use the Admin contact noted in the Terms dialog. Guest data expires automatically after 30 days of inactivity.',
    ],
  },
  terms: {
    title: 'Terms of play',
    body: [
      'Dugout Arena is an independent, original cricket auction game. It is not affiliated with, endorsed by, or connected to any cricket board, league or franchise. All players, teams and statistics are fictional illustrative sample data.',
      'Play fair: one participant account (or guest session) per person per room, no bid manipulation, and no abusive room names or chat. Hosts may remove participants; reports are reviewed by moderators.',
      'Auctions are games of strategy between friends. Nothing on Dugout Arena involves real money, gambling, or prizes of monetary value.',
      'Rooms left idle may be closed by moderators. We may update these terms as the platform evolves.',
    ],
  },
}

export function SiteFooter() {
  const [legal, setLegal] = useState<keyof typeof LEGAL | null>(null)

  return (
    <footer className="mt-auto border-t border-border/70 bg-background">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="space-y-4 max-w-sm">
            <BrandLockup />
            <p className="text-sm text-muted-foreground">
              Live multiplayer cricket auctions. Bring your friends, pick a franchise, and fight for
              your squad under the hammer.
            </p>
          </div>

          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2 text-sm sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <p className="eyebrow text-muted-foreground mb-1">Play</p>
              <Link href="/play" className="text-muted-foreground hover:text-foreground transition-colors">Create or join</Link>
              <Link href="/auctions" className="text-muted-foreground hover:text-foreground transition-colors">Public auctions</Link>
              <Link href="/players" className="text-muted-foreground hover:text-foreground transition-colors">Player pool</Link>
            </div>
            <div className="flex flex-col gap-2">
              <p className="eyebrow text-muted-foreground mb-1">Learn</p>
              <Link href="/rules" className="text-muted-foreground hover:text-foreground transition-colors">Auction rules</Link>
              <button onClick={() => setLegal('privacy')} className="text-left text-muted-foreground hover:text-foreground transition-colors">
                Privacy
              </button>
              <button onClick={() => setLegal('terms')} className="text-left text-muted-foreground hover:text-foreground transition-colors">
                Terms
              </button>
            </div>
            <div className="flex flex-col gap-2">
              <p className="eyebrow text-muted-foreground mb-1">More</p>
              <Link href="/records" className="text-muted-foreground hover:text-foreground transition-colors">Records</Link>
              <Link href="/profile" className="text-muted-foreground hover:text-foreground transition-colors">Profile</Link>
              <Link href="/settings" className="text-muted-foreground hover:text-foreground transition-colors">Settings</Link>
              <Link href="/admin" className="text-muted-foreground hover:text-foreground transition-colors">Admin</Link>
            </div>
          </nav>
        </div>

        <div className="mt-8 flex flex-col gap-3 border-t border-border/70 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2">
            <Gavel className="size-3.5 mt-0.5 shrink-0" aria-hidden="true" />
            Dugout Arena is an independent game. No affiliation with any cricket board, league or
            franchise. Player data is illustrative sample data.
          </p>
          <p className="flex items-center gap-1.5 shrink-0">
            <Scale className="size-3.5" aria-hidden="true" />
            Play money only — no real-world wagering.
          </p>
        </div>
      </div>

      <Dialog open={legal !== null} onOpenChange={(v) => !v && setLegal(null)}>
        <DialogContent className="sm:max-w-lg">
          {legal && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 font-display text-lg">
                  <ShieldQuestion className="size-5 text-primary" />
                  {LEGAL[legal].title}
                </DialogTitle>
                <DialogDescription asChild>
                  <div className="space-y-3 text-sm text-muted-foreground pt-2">
                    {LEGAL[legal].body.map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                  </div>
                </DialogDescription>
              </DialogHeader>
              <Button variant="outline" onClick={() => setLegal(null)}>
                Close
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </footer>
  )
}
