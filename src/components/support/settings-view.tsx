'use client'

import { useState, useSyncExternalStore } from 'react'
import { useTheme } from 'next-themes'
import {
  Ghost,
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  Monitor,
  Palette,
  ShieldCheck,
  Sparkles,
  Sun,
  UserRound,
  Volume2,
  Wind,
  UserRoundPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { SectionHeading } from '@/components/ui-bits'
import { AuthDialog } from '@/components/auth-dialogs'
import { useSession } from '@/components/session-provider'
import { NameEditor } from '@/components/support/profile-view'
import { initialsFor } from '@/components/player-avatar'
import { usePrefs, type MotionPref } from '@/lib/prefs'

const emptySubscribe = () => () => {}

/** True once hydrated on the client — lets persisted prefs / theme render without SSR mismatch. */
function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )
}

function SectionCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <section className="rounded-xl border bg-card p-6">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  onCheckedChange,
}: {
  id: string
  label: string
  description: string
  checked: boolean
  onCheckedChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-border/70 py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-sm font-medium">
          {label}
        </Label>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} className="mt-1 shrink-0" />
    </div>
  )
}

function OptionCard({
  active,
  onClick,
  icon: Icon,
  title,
  description,
  ariaLabel,
}: {
  active: boolean
  onClick: () => void
  icon: React.ComponentType<{ className?: string }>
  title: string
  description: string
  ariaLabel: string
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={ariaLabel}
      onClick={onClick}
      className={cn(
        'flex min-h-16 w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'border-primary bg-primary/10'
          : 'border-border bg-card hover:border-line-strong hover:bg-surface-raised'
      )}
    >
      <span
        className={cn(
          'inline-flex size-9 shrink-0 items-center justify-center rounded-lg',
          active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
        )}
      >
        <Icon className="size-4.5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block font-display font-semibold leading-tight">{title}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{description}</span>
      </span>
    </button>
  )
}

export function SettingsView() {
  const { resolvedTheme, setTheme } = useTheme()
  const { identity, loading, rename, auth } = useSession()
  const prefs = usePrefs()
  // Persisted prefs + next-themes only settle after hydration — gate on mount
  // so the server-rendered HTML (defaults) never mismatches.
  const mounted = useMounted()
  const [authOpen, setAuthOpen] = useState(false)

  async function signOut() {
    const res = await auth('logout')
    if (res.ok) toast.success('Signed out — playing as guest now')
    else toast.error(res.error.message)
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <SectionHeading
        eyebrow="Dial it in"
        title="Settings"
        description="Small comforts for long auctions. Everything here is saved to this browser — no account needed."
      />

      <div className="mt-8 space-y-4 sm:space-y-6">
        {/* ── Appearance ───────────────────────────────────────────────── */}
        <SectionCard
          icon={Palette}
          title="Appearance"
          description="Pick the light under which you'd like to do your bidding."
        >
          <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Theme">
            <OptionCard
              active={mounted ? resolvedTheme !== 'light' : true}
              onClick={() => setTheme('dark')}
              icon={Moon}
              title="Night Match"
              description="The default floodlit look — deep greens, volt highlights, gold moments."
              ariaLabel="Use the dark Night Match theme"
            />
            <OptionCard
              active={mounted ? resolvedTheme === 'light' : false}
              onClick={() => setTheme('light')}
              icon={Sun}
              title="Day Match"
              description="Bright daylight surfaces with the same volt-and-gold personality."
              ariaLabel="Use the light Day Match theme"
            />
          </div>
        </SectionCard>

        {/* ── Auction room ─────────────────────────────────────────────── */}
        <SectionCard
          icon={Volume2}
          title="Auction room"
          description="Defaults applied whenever you enter a live auction room."
        >
          <SwitchRow
            id="pref-sound"
            label="Bid ticks & gavel sounds"
            description="Subtle audio cues while bidding is live — new bids, the hammer, lot changes."
            checked={mounted ? prefs.soundEffects : true}
            onCheckedChange={prefs.setSoundEffects}
          />
          <SwitchRow
            id="pref-chat"
            label="Show chat by default"
            description="Whether the chat panel starts open when you join a room. You can always toggle it inside."
            checked={mounted ? prefs.chatVisible : true}
            onCheckedChange={prefs.setChatVisible}
          />
        </SectionCard>

        {/* ── Motion ───────────────────────────────────────────────────── */}
        <SectionCard
          icon={Wind}
          title="Motion"
          description="How much movement — countdown pulses, card lifts, panel slides — you want."
        >
          <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Motion preference">
            <OptionCard
              active={mounted ? prefs.reduceMotion === 'system' : true}
              onClick={() => prefs.setReduceMotion('system')}
              icon={Monitor}
              title="Follow system"
              description="Mirror your device's reduced-motion setting."
              ariaLabel="Follow the system motion setting"
            />
            <OptionCard
              active={mounted ? prefs.reduceMotion === 'on' : false}
              onClick={() => prefs.setReduceMotion('on')}
              icon={Wind}
              title="Reduce"
              description="Calm, minimal movement everywhere."
              ariaLabel="Always reduce motion"
            />
            <OptionCard
              active={mounted ? prefs.reduceMotion === 'off' : false}
              onClick={() => prefs.setReduceMotion('off')}
              icon={Sparkles}
              title="Full"
              description="All the broadcast flourishes."
              ariaLabel="Use full motion"
            />
          </div>
        </SectionCard>

        {/* ── Account ──────────────────────────────────────────────────── */}
        <SectionCard
          icon={UserRound}
          title="Account"
          description="Who the auction room sees. Accounts are optional — guests play everything."
        >
          {loading || !identity ? (
            <div className="flex items-center gap-4" role="status" aria-label="Loading your identity">
              <Skeleton className="size-14 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-7 w-40" />
                <Skeleton className="h-4 w-24" />
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <span
                  aria-hidden="true"
                  className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/15 font-display text-lg font-semibold text-primary ring-2 ring-primary/50"
                >
                  {initialsFor(identity.displayName)}
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <NameEditor displayName={identity.displayName} onSave={rename} />
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    {identity.isGuest ? (
                      <>
                        <Ghost className="size-3.5" aria-hidden="true" />
                        Guest session — history stays in this browser
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="size-3.5 text-success" aria-hidden="true" />
                        <span className="truncate">Signed in as {identity.email}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-border/70 pt-4">
                {identity.isGuest ? (
                  <>
                    <Button variant="outline" onClick={() => setAuthOpen(true)}>
                      <LogIn className="size-4" aria-hidden="true" />
                      Sign in
                    </Button>
                    <Button onClick={() => setAuthOpen(true)}>
                      <UserRoundPlus className="size-4" aria-hidden="true" />
                      Create account
                    </Button>
                  </>
                ) : (
                  <Button variant="outline" onClick={() => void signOut()}>
                    <LogOut className="size-4" aria-hidden="true" />
                    Sign out
                  </Button>
                )}
              </div>
            </div>
          )}
        </SectionCard>

        {/* Chat panel note lives with the chat switch; keep a tiny hint here too */}
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <MessageSquare className="size-3.5 shrink-0" aria-hidden="true" />
          Preferences are stored in this browser only (localStorage) and apply to live rooms
          instantly.
        </p>
      </div>

      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  )
}
