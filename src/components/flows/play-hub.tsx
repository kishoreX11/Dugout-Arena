'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Gavel,
  Ghost,
  Info,
  Layers,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import type { FranchiseDTO } from '@shared/types'
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@shared/constants'
import { cn } from '@/lib/utils'
import { warmAuctionEngine } from '@/lib/warm-engine'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState, SectionHeading, StatusPill } from '@/components/ui-bits'
import { FranchiseCrest } from '@/components/franchise-crest'
import { apiGet, type MyRoom } from '@/components/flows/api'

/** Strip anything that can never appear in a room code. */
const CODE_CHARS_ONLY = new RegExp(`[^${ROOM_CODE_ALPHABET}]`, 'g')

const ROLE_BADGES: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' }> = {
  HOST: { label: 'Host', variant: 'default' },
  PLAYER: { label: 'Player', variant: 'secondary' },
  SPECTATOR: { label: 'Spectator', variant: 'outline' },
}

const HOST_BULLETS = [
  { icon: Layers, text: 'Mega or Mini formats' },
  { icon: ShieldCheck, text: 'Private with a code, or public in Discover' },
  { icon: SlidersHorizontal, text: 'Configurable purses, squads & timers' },
]

export function PlayHub() {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [rooms, setRooms] = useState<MyRoom[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [franchises, setFranchises] = useState<FranchiseDTO[]>([])
  const hasLoaded = useRef(false)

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
        // First load: show the error state; later refreshes keep the old list.
        if (!hasLoaded.current) setLoadError(true)
        else toast.error(mine.error.message)
      }
      if (fr.ok) setFranchises(fr.data.franchises)
      hasLoaded.current = true
    } catch {
      // apiGet never throws; this is just belt and braces.
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    warmAuctionEngine()
    void load()
  }, [load])

  function refresh() {
    setRefreshing(true)
    void load()
  }

  function join(e: React.FormEvent) {
    e.preventDefault()
    const c = code.toUpperCase()
    if (c.length !== ROOM_CODE_LENGTH) return
    router.push(`/room/${c}`)
  }

  const canJoin = code.length === ROOM_CODE_LENGTH

  return (
    <>
      {/* ── Join / host ─────────────────────────────────────────────────── */}
      <section className="floodlight">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
          <SectionHeading
            eyebrow="Get in the game"
            title="Create or join an auction"
            description="Got an invite code from your commissioner? Or fancy running the show yourself? Pick a door."
          />

          <div className="mt-8 grid gap-4 md:grid-cols-2 md:gap-6">
            {/* Join card */}
            <motion.section
              id="join"
              aria-labelledby="join-title"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-xl border border-border bg-card p-6 sm:p-8"
            >
              <p className="eyebrow text-primary">Have a code?</p>
              <h3 id="join-title" className="mt-3 font-display text-xl font-bold sm:text-2xl">
                Join your friends&rsquo; auction
              </h3>
              <form onSubmit={join} className="mt-6 space-y-4" noValidate>
                <div className="space-y-2">
                  <label htmlFor="room-code" className="text-sm font-medium">
                    Room code
                  </label>
                  <Input
                    id="room-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase().replace(CODE_CHARS_ONLY, '').slice(0, ROOM_CODE_LENGTH))}
                    placeholder="QX7B4M"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    aria-describedby="room-code-help"
                    className="h-14 rounded-lg bg-surface-raised text-center font-display text-2xl font-semibold uppercase tracking-[0.45em] pl-[0.45em] tnum"
                  />
                  <p id="room-code-help" className="text-xs text-muted-foreground">
                    The 6-character code from the host. Codes skip look-alike letters (no I, O, 0 or 1).
                  </p>
                </div>
                <Button
                  type="submit"
                  size="lg"
                  disabled={!canJoin}
                  className="w-full font-condensed text-base uppercase tracking-wider"
                >
                  Enter the auction
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </form>
            </motion.section>

            {/* Host card */}
            <motion.section
              aria-labelledby="host-title"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="pitch-stripes rounded-xl border border-border bg-card p-6 sm:p-8"
            >
              <p className="eyebrow text-primary">Feeling like a commissioner?</p>
              <h3 id="host-title" className="mt-3 font-display text-xl font-bold sm:text-2xl">
                Host your own auction
              </h3>
              <p className="mt-2 text-muted-foreground">
                Set the purse, pick the franchises and drop the hammer when you are ready. You keep the gavel,
                the clock and the pause button.
              </p>
              <ul className="mt-6 space-y-2.5">
                {HOST_BULLETS.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-2.5 text-sm">
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
                      <Icon className="size-3.5" aria-hidden="true" />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
              <Button asChild size="lg" className="mt-6 w-full font-condensed text-base uppercase tracking-wider">
                <Link href="/create">
                  <Gavel className="size-4" aria-hidden="true" />
                  Start an auction
                </Link>
              </Button>
            </motion.section>
          </div>
        </div>
      </section>

      {/* ── Your rooms ──────────────────────────────────────────────────── */}
      <section aria-labelledby="your-rooms-heading" className="border-t border-border/70">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow text-primary">Where you left off</p>
              <h2 id="your-rooms-heading" className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">
                Your rooms
              </h2>
            </div>
            <Button variant="ghost" size="sm" onClick={refresh} disabled={refreshing}>
              <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} aria-hidden="true" />
              Refresh
            </Button>
          </div>

          <div className="mt-6">
            {rooms === null ? (
              <div className="space-y-3" role="status" aria-label="Loading your rooms">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-[4.5rem] rounded-xl" />
                ))}
              </div>
            ) : loadError ? (
              <EmptyState
                icon={TriangleAlert}
                title="Couldn't load your rooms"
                description="Something went wrong on the way to the pavilion. Check your connection and try again."
                action={
                  <Button variant="outline" onClick={refresh}>
                    <RotateCcw className="size-4" aria-hidden="true" />
                    Try again
                  </Button>
                }
              />
            ) : rooms.length === 0 ? (
              <EmptyState
                icon={Ghost}
                title="No rooms yet"
                description="Auctions you host or join from this browser will show up here — live at the table, then in your history after the podium."
                action={
                  <Button asChild>
                    <Link href="/create">
                      <Gavel className="size-4" aria-hidden="true" />
                      Host your first auction
                    </Link>
                  </Button>
                }
              />
            ) : (
              <div className="space-y-6">
                {(() => {
                  const atTable = rooms.filter((r) => r.active)
                  const past = rooms.filter((r) => !r.active)
                  const row = (room: MyRoom, live: boolean) => {
                    const role = ROLE_BADGES[room.role] ?? { label: room.role, variant: 'outline' as const }
                    const myFranchise = room.myFranchiseId ? franchises.find((f) => f.id === room.myFranchiseId) : null
                    const done = room.status === 'COMPLETED'
                    const href = done ? `/results/${room.code}` : `/room/${room.code}`
                    return (
                      <li>
                        <Link
                          href={href}
                          className="group flex min-h-16 items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-line-strong hover:bg-surface-raised focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                              {live && (
                                <span className="relative flex size-2 shrink-0" aria-hidden="true">
                                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success/60" />
                                  <span className="relative inline-flex size-2 rounded-full bg-success" />
                                </span>
                              )}
                              <p className="truncate font-display font-semibold">{room.name}</p>
                              <StatusPill status={room.status} />
                            </div>
                            <p className="mt-1 truncate text-sm text-muted-foreground">
                              Hosted by {room.hostName} · {room.format === 'MEGA' ? 'Mega' : 'Mini'} ·{' '}
                              {live ? `${room.participantCount} in the room` : done ? 'at the podium' : 'reopen by code'}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {myFranchise && (
                              <span className="hidden items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium md:inline-flex">
                                <FranchiseCrest franchise={myFranchise} size="sm" />
                                {myFranchise.shortName}
                              </span>
                            )}
                            <Badge
                              variant={role.variant}
                              className="hidden font-condensed uppercase tracking-wider sm:inline-flex"
                            >
                              {role.label}
                            </Badge>
                            <span className="rounded-md border border-border bg-muted px-2 py-1 font-display text-sm font-semibold tracking-[0.2em] tnum">
                              {room.code}
                            </span>
                            <ArrowRight
                              className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          </div>
                        </Link>
                      </li>
                    )
                  }
                  return (
                    <>
                      {atTable.length > 0 && (
                        <section aria-label="Rooms where you are at the table">
                          <h3 className="mb-2 flex items-center gap-2 font-condensed text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                            <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                            At the table
                          </h3>
                          <ul className="space-y-3">{atTable.map((room) => row(room, true))}</ul>
                        </section>
                      )}
                      {past.length > 0 && (
                        <section aria-label="Past auction rooms">
                          <h3 className="mb-2 flex items-center gap-2 font-condensed text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                            <span className="size-1.5 rounded-full bg-muted-foreground/60" aria-hidden="true" />
                            Past auctions
                          </h3>
                          <ul className="space-y-3">{past.map((room) => row(room, false))}</ul>
                        </section>
                      )}
                    </>
                  )
                })()}
              </div>
            )}
          </div>

          <p className="mt-6 flex items-start gap-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Rooms you join or host are tied to this browser session — create an account to keep them across
            devices.
          </p>
        </div>
      </section>
    </>
  )
}
