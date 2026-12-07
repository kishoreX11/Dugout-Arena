'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Check,
  Ghost,
  Gavel,
  Info,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TriangleAlert,
  UserRoundPlus,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import type { FranchiseDTO } from '@shared/types'
import { DISPLAY_NAME_MAX, DISPLAY_NAME_MIN } from '@shared/constants'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState, SectionHeading, StatusPill } from '@/components/ui-bits'
import { FranchiseCrest } from '@/components/franchise-crest'
import { initialsFor } from '@/components/player-avatar'
import { AuthDialog } from '@/components/auth-dialogs'
import { useSession } from '@/components/session-provider'
import { apiGet, type MyRoom } from '@/components/flows/api'

const ROLE_BADGES: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' }> = {
  HOST: { label: 'Host', variant: 'default' },
  PLAYER: { label: 'Player', variant: 'secondary' },
  SPECTATOR: { label: 'Spectator', variant: 'outline' },
}

const DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** Inline display-name editor (shared between the profile and settings pages). */
export function NameEditor({
  displayName,
  onSave,
}: {
  displayName: string
  onSave: (name: string) => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(displayName)
  const [saving, setSaving] = useState(false)

  async function save() {
    const name = draft.trim()
    if (name.length < DISPLAY_NAME_MIN || name.length > DISPLAY_NAME_MAX) {
      toast.error(`Names are ${DISPLAY_NAME_MIN}–${DISPLAY_NAME_MAX} characters — letters, numbers, spaces`)
      return
    }
    setSaving(true)
    const ok = await onSave(name)
    setSaving(false)
    if (ok) {
      toast.success('Display name updated')
      setEditing(false)
    } else {
      toast.error('Could not update name — 2–24 characters, letters and numbers')
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <p className="min-w-0 truncate font-display text-2xl font-bold sm:text-3xl" aria-live="polite">
          {displayName}
        </p>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          aria-label="Edit display name"
          onClick={() => {
            setDraft(displayName)
            setEditing(true)
          }}
        >
          <Pencil className="size-4" aria-hidden="true" />
        </Button>
      </div>
    )
  }

  return (
    <div className="flex max-w-md flex-wrap items-center gap-2">
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value.slice(0, DISPLAY_NAME_MAX))}
        autoFocus
        maxLength={DISPLAY_NAME_MAX}
        aria-label="Display name"
        className="h-11"
        onKeyDown={(e) => {
          if (e.key === 'Enter') void save()
          if (e.key === 'Escape') setEditing(false)
        }}
      />
      <Button onClick={() => void save()} disabled={saving} className="h-11">
        {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
        Save
      </Button>
      <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving} className="h-11" aria-label="Cancel editing">
        <X className="size-4" aria-hidden="true" />
      </Button>
    </div>
  )
}

export function ProfileView() {
  const { identity, loading, rename } = useSession()
  const [rooms, setRooms] = useState<MyRoom[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [franchises, setFranchises] = useState<FranchiseDTO[]>([])
  const [authOpen, setAuthOpen] = useState(false)

  const load = useCallback(async () => {
    try {
      const [mine, fr] = await Promise.all([
        apiGet<{ rooms: MyRoom[] }>('/api/rooms/mine'),
        apiGet<{ franchises: FranchiseDTO[] }>('/api/franchises'),
      ])
      if (mine.ok) {
        setRooms(mine.data.rooms)
        setLoadError(false)
      } else {
        setLoadError(true)
      }
      if (fr.ok) setFranchises(fr.data.franchises)
    } catch {
      // apiGet never throws; this is just belt and braces.
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function refresh() {
    setRefreshing(true)
    void load()
  }

  return (
    <>
      {/* ── Identity ───────────────────────────────────────────────────── */}
      <section className="floodlight border-b border-border/70">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
          <SectionHeading
            eyebrow="Your corner of the pavilion"
            title="Profile"
            description="Who the auction room sees — and everywhere you've been under the hammer."
          />

          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {/* identity card */}
            <div className="rounded-xl border bg-card p-6 lg:col-span-2">
              {loading || !identity ? (
                <div className="flex items-center gap-4" role="status" aria-label="Loading your identity">
                  <Skeleton className="size-20 rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-8 w-44" />
                    <Skeleton className="h-4 w-28" />
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                  <span
                    aria-hidden="true"
                    className="inline-flex size-20 shrink-0 items-center justify-center rounded-full bg-primary/15 font-display text-2xl font-semibold text-primary ring-2 ring-primary/50"
                  >
                    {initialsFor(identity.displayName)}
                  </span>
                  <div className="min-w-0 flex-1 space-y-2">
                    <NameEditor displayName={identity.displayName} onSave={rename} />
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      {identity.isGuest ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium">
                            <Ghost className="size-3" aria-hidden="true" />
                            Guest session
                          </span>
                          playing without an account
                        </>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-success">
                            <ShieldCheck className="size-3" aria-hidden="true" />
                            Signed in
                          </span>
                          <span className="truncate">{identity.email}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* guest → account card */}
            <div className="rounded-xl border border-primary/40 bg-primary/5 p-6">
              {!identity || identity.isGuest ? (
                <>
                  <UserRoundPlus className="size-6 text-primary" aria-hidden="true" />
                  <h3 className="mt-3 font-display text-lg font-bold">Create an account to keep your record</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    Accounts are optional and free. Sign up and your name, rooms and history survive
                    new devices — everything you did as a guest carries over.
                  </p>
                  <Button className="mt-4 w-full" onClick={() => setAuthOpen(true)}>
                    <UserRoundPlus className="size-4" aria-hidden="true" />
                    Create an account
                  </Button>
                </>
              ) : (
                <>
                  <ShieldCheck className="size-6 text-success" aria-hidden="true" />
                  <h3 className="mt-3 font-display text-lg font-bold">Your record is safe</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    You are signed in, so your rooms, squads and history follow this account to any
                    device. Manage the name above or tweak preferences in Settings.
                  </p>
                  <Button asChild variant="outline" className="mt-4 w-full">
                    <Link href="/settings">Open settings</Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── Auction history ────────────────────────────────────────────── */}
      <section aria-labelledby="history-heading">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow text-primary">Lobby to podium</p>
              <h2 id="history-heading" className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Auction history
              </h2>
            </div>
            <Button variant="ghost" size="sm" onClick={refresh} disabled={refreshing}>
              <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} aria-hidden="true" />
              Refresh
            </Button>
          </div>

          <div className="mt-6">
            {rooms === null ? (
              <div className="space-y-3" role="status" aria-label="Loading your auction history">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-[5.5rem] rounded-xl" />
                ))}
              </div>
            ) : loadError ? (
              <div className="rounded-xl border bg-card">
                <EmptyState
                  icon={TriangleAlert}
                  title="Couldn't load your history"
                  description="Something went wrong on the way to the pavilion. Check your connection and try again."
                  action={
                    <Button variant="outline" onClick={() => void load()}>
                      <RotateCcw className="size-4" aria-hidden="true" />
                      Try again
                    </Button>
                  }
                />
              </div>
            ) : rooms.length === 0 ? (
              <div className="rounded-xl border bg-card">
                <EmptyState
                  icon={Ghost}
                  title="No auctions yet"
                  description="Rooms you host or join will show up here — from the first nomination to the final squad."
                  action={
                    <Button asChild>
                      <Link href="/create">
                        <Gavel className="size-4" aria-hidden="true" />
                        Host your first auction
                      </Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="space-y-3">
                {rooms.map((room) => {
                  const role = ROLE_BADGES[room.role] ?? { label: room.role, variant: 'outline' as const }
                  const myFranchise = room.myFranchiseId
                    ? franchises.find((f) => f.id === room.myFranchiseId)
                    : null
                  const done = room.status === 'COMPLETED'
                  return (
                    <li
                      key={room.code}
                      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                          <p className="truncate font-display font-semibold">{room.name}</p>
                          <StatusPill status={room.status} />
                          {room.active && room.status !== 'COMPLETED' && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
                              <span className="size-1.5 animate-pulse rounded-full bg-success" aria-hidden="true" />
                              At the table
                            </span>
                          )}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                          <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-display text-xs font-semibold tracking-[0.2em] tnum">
                            {room.code}
                          </span>
                          <Badge variant={role.variant} className="font-condensed uppercase tracking-wider">
                            {role.label}
                          </Badge>
                          {myFranchise && (
                            <span className="inline-flex items-center gap-1.5">
                              <FranchiseCrest franchise={myFranchise} size="sm" />
                              <span className="truncate">{myFranchise.name}</span>
                            </span>
                          )}
                          <span className="tnum">{DATE_FMT.format(new Date(room.createdAt))}</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {done ? (
                          <>
                            <Button asChild variant="outline" size="sm">
                              <Link href={`/room/${room.code}`}>Open room</Link>
                            </Button>
                            <Button asChild size="sm">
                              <Link href={`/results/${room.code}`}>
                                View results
                                <ArrowRight className="size-4" aria-hidden="true" />
                              </Link>
                            </Button>
                          </>
                        ) : (
                          <Button asChild size="sm">
                            <Link href={`/room/${room.code}`}>
                              Open room
                              <ArrowRight className="size-4" aria-hidden="true" />
                            </Link>
                          </Button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {identity?.isGuest && (
            <p className={cn('mt-6 flex items-start gap-2 text-xs text-muted-foreground')}>
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              Rooms you join or host are tied to this browser session — create an account to keep them
              across devices.
            </p>
          )}
        </div>
      </section>

      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} defaultTab="register" />
    </>
  )
}
