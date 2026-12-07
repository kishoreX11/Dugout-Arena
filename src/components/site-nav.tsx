'use client'

import { useState, useSyncExternalStore } from 'react'
import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import { useTheme } from 'next-themes'
import { motion } from 'framer-motion'
import { Check, LogOut, Menu, Moon, Pencil, Sun, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { BrandLockup } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useSession } from '@/components/session-provider'
import { AuthDialog } from '@/components/auth-dialogs'

const LINKS = [
  { href: '/play', label: 'Play' },
  { href: '/auctions', label: 'Auctions' },
  { href: '/players', label: 'Players' },
  { href: '/rules', label: 'Rules' },
]

function NavLinkStatus() {
  const { pending } = useLinkStatus()
  if (!pending) return null
  return (
    <span
      aria-hidden="true"
      className="ml-1.5 inline-block size-1.5 rounded-full bg-primary animate-pulse"
    />
  )
}

export function SiteNav() {
  const pathname = usePathname()
  const { identity, rename, auth } = useSession()
  const { resolvedTheme, setTheme } = useTheme()
  const [authOpen, setAuthOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')

  // next-themes resolves the theme only on the client — guard the toggle so
  // server and client markup match (no hydration mismatch). useSyncExternalStore
  // is the lint-clean way to read "are we hydrated" without effect-driven state.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  async function saveName() {
    const name = nameDraft.trim()
    if (!name) return setEditingName(false)
    const ok = await rename(name)
    if (ok) {
      toast.success('Display name updated')
      setEditingName(false)
    } else {
      toast.error('Could not update name — 2–24 characters, letters and numbers')
    }
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="Dugout Arena home" className="rounded-lg focus-visible:ring-2 focus-visible:ring-ring">
          <BrandLockup compact />
        </Link>

        <nav aria-label="Primary" className="hidden md:flex items-center gap-1 ml-4">
          {LINKS.map((l) => {
            const active = pathname.startsWith(l.href)
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  'relative inline-flex items-center px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-150 hover:bg-accent/70 hover:text-accent-foreground',
                  active ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                {l.label}
                <NavLinkStatus />
                {active && (
                  <motion.span
                    layoutId="site-nav-active-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="pointer-events-none absolute inset-x-2.5 -bottom-0.5 h-0.5 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                )}
              </Link>
            )
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={hydrated && resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
          >
            <Sun className="size-4 dark:hidden" />
            <Moon className="hidden size-4 dark:block" />
          </Button>

          {/* Identity */}
          {identity && !identity.isGuest && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2 max-w-44">
                  <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                  <span className="truncate">{identity.displayName}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-xs text-muted-foreground truncate">
                  {identity.email}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/profile"><UserRound className="size-4" /> Profile</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/settings"><Check className="size-4" /> Settings</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={async () => {
                    const res = await auth('logout')
                    if (res.ok) toast.success('Signed out — playing as guest now')
                  }}
                >
                  <LogOut className="size-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {identity?.isGuest && (
            <Button variant="outline" size="sm" onClick={() => setAuthOpen(true)} className="hidden sm:inline-flex">
              Sign in
            </Button>
          )}

          <Button asChild size="sm" className="hidden sm:inline-flex font-condensed uppercase tracking-wider text-base">
            <Link href="/create">Host an auction</Link>
          </Button>

          {/* Mobile menu */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <div className="mt-2 space-y-1">
                {LINKS.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'block px-3 py-2.5 rounded-lg text-sm font-medium',
                      pathname.startsWith(l.href) ? 'text-primary bg-accent' : 'text-muted-foreground'
                    )}
                  >
                    {l.label}
                  </Link>
                ))}
              </div>
              <div className="mt-4 space-y-2">
                <Button asChild className="w-full font-condensed uppercase tracking-wider text-base">
                  <Link href="/create" onClick={() => setMobileOpen(false)}>Host an auction</Link>
                </Button>
                {identity?.isGuest && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setMobileOpen(false)
                      setAuthOpen(true)
                    }}
                  >
                    Sign in
                  </Button>
                )}
              </div>

              {/* Guest rename */}
              {identity?.isGuest && (
                <div className="mt-6 border-t border-border pt-4">
                  <p className="eyebrow text-muted-foreground mb-2">Playing as guest</p>
                  {editingName ? (
                    <div className="flex gap-2">
                      <Input
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        maxLength={24}
                        autoFocus
                        onKeyDown={(e) => e.key === 'Enter' && void saveName()}
                        aria-label="Display name"
                      />
                      <Button size="sm" onClick={() => void saveName()}>
                        <Check className="size-4" />
                      </Button>
                    </div>
                  ) : (
                    <button
                      className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2.5 text-sm hover:bg-accent"
                      onClick={() => {
                        setNameDraft(identity.displayName)
                        setEditingName(true)
                      }}
                    >
                      <span className="truncate">{identity.displayName}</span>
                      <Pencil className="size-3.5 text-muted-foreground" />
                    </button>
                  )}
                </div>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </div>
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </header>
  )
}
