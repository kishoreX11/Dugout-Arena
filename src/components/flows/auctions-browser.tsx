'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Eye, Flag, Gavel, LogIn, Play, RefreshCw, RotateCcw, Search, SearchX, Trophy, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import type { RoomStatus } from '@shared/types'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EmptyState, SectionHeading, StatusPill } from '@/components/ui-bits'
import { apiGet, type PublicRoom } from '@/components/flows/api'
import { ReportDialog } from '@/components/flows/report-dialog'

const STATUS_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'LOBBY', label: 'Lobby' },
  { value: 'LIVE', label: 'Live' },
  { value: 'COMPLETED', label: 'Completed' },
] as const
type StatusFilter = (typeof STATUS_FILTERS)[number]['value']

type FormatFilter = 'ALL' | 'MEGA' | 'MINI'

const POLL_INTERVAL_MS = 15_000

function ctaFor(room: PublicRoom): { label: string; href: string; variant: 'default' | 'outline' | 'ghost'; icon: React.ReactNode } {
  switch (room.status) {
    case 'LOBBY':
      return { label: 'Join', href: `/room/${room.code}`, variant: 'default', icon: <LogIn className="size-4" aria-hidden="true" /> }
    case 'LIVE':
    case 'PAUSED':
      return { label: 'Watch live', href: `/room/${room.code}`, variant: 'outline', icon: <Play className="size-4" aria-hidden="true" /> }
    default:
      return { label: 'View results', href: `/results/${room.code}`, variant: 'ghost', icon: <Trophy className="size-4" aria-hidden="true" /> }
  }
}

export function AuctionsBrowser() {
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('ALL')
  const [format, setFormat] = useState<FormatFilter>('ALL')
  const [rooms, setRooms] = useState<PublicRoom[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [reportFor, setReportFor] = useState<PublicRoom | null>(null)
  const hasLoaded = useRef(false)

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchText.trim().slice(0, 60)), 300)
    return () => clearTimeout(t)
  }, [searchText])

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      try {
        const params = new URLSearchParams()
        if (search) params.set('search', search)
        if (status !== 'ALL') params.set('status', status)
        if (format !== 'ALL') params.set('format', format)
        const qs = params.toString()
        const res = await apiGet<{ rooms: PublicRoom[] }>(`/api/rooms${qs ? `?${qs}` : ''}`)
        if (res.ok) {
          setRooms(res.data.rooms)
          setLoadError(false)
        } else {
          // First load: show the error state; later refreshes keep the stale list.
          if (!hasLoaded.current) setLoadError(true)
          else if (!opts?.silent) toast.error(res.error.message)
        }
        hasLoaded.current = true
      } catch {
        // apiGet never throws; this is just belt and braces.
      } finally {
        setRefreshing(false)
      }
    },
    [search, status, format]
  )

  // Refetch whenever the controls change.
  useEffect(() => {
    void load()
  }, [load])

  // Auto-poll every 15 seconds (cleaned up on unmount / control change).
  useEffect(() => {
    const id = setInterval(() => {
      void load({ silent: true })
    }, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [load])

  function refresh() {
    setRefreshing(true)
    void load()
  }

  const hasFilters = search !== '' || status !== 'ALL' || format !== 'ALL'
  const loading = rooms === null && !loadError

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading
          eyebrow="Discovery"
          title="Public auctions"
          description="Lobbies and live sales open to everyone. Grab a franchise, or pull up a seat and watch the hammer fall."
        />
        <Button asChild variant="outline" className="shrink-0">
          <Link href="/create">
            <Gavel className="size-4" aria-hidden="true" />
            Host your own
          </Link>
        </Button>
      </div>

      {/* ── Controls ─────────────────────────────────────────────────────── */}
      <div className="mt-8 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search auctions by name or code…"
            aria-label="Search public auctions by name or code"
            className="pl-9"
            maxLength={60}
          />
        </div>

        <div
          role="group"
          aria-label="Filter by status"
          className="flex items-center gap-1 self-start rounded-lg border border-border bg-card p-1 lg:self-auto"
        >
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setStatus(f.value)}
              aria-pressed={status === f.value}
              className={cn(
                'h-9 rounded-md px-3 text-sm font-medium transition-colors',
                status === f.value
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Select value={format} onValueChange={(v) => setFormat(v as FormatFilter)}>
            <SelectTrigger aria-label="Filter by format" className="w-full sm:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All formats</SelectItem>
              <SelectItem value="MEGA">Mega auctions</SelectItem>
              <SelectItem value="MINI">Mini auctions</SelectItem>
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            aria-label="Refresh the list"
            onClick={refresh}
            className="shrink-0"
          >
            <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} aria-hidden="true" />
          </Button>
        </div>
      </div>
      <p className="mt-2.5 text-xs text-muted-foreground">
        The list refreshes itself every {POLL_INTERVAL_MS / 1000} seconds.
      </p>

      {/* ── Grid ─────────────────────────────────────────────────────────── */}
      <div className="mt-6 sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:gap-4" aria-busy={loading || undefined}>
        {loading ? (
          <>
            <span role="status" aria-label="Loading auctions" className="sr-only" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="mb-4 sm:mb-0">
                <Skeleton className="h-52 rounded-xl" />
              </div>
            ))}
          </>
        ) : loadError && rooms === null ? (
          <div className="sm:col-span-2 lg:col-span-3">
            <EmptyState
              icon={TriangleAlert}
              title="Couldn't load public auctions"
              description="The scoreboard went dark for a moment. Check your connection and try again."
              action={
                <Button variant="outline" onClick={refresh}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Try again
                </Button>
              }
            />
          </div>
        ) : rooms !== null && rooms.length === 0 ? (
          <div className="sm:col-span-2 lg:col-span-3">
            <EmptyState
              icon={SearchX}
              title={hasFilters ? 'No auctions match your filters' : 'No public auctions right now'}
              description={
                hasFilters
                  ? 'Try a different name, or clear the filters to see everything on the board.'
                  : 'The board is empty — but the gavel is warm. Be the first to host one tonight.'
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {hasFilters && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSearchText('')
                        setStatus('ALL')
                        setFormat('ALL')
                      }}
                    >
                      <RotateCcw className="size-4" aria-hidden="true" />
                      Clear filters
                    </Button>
                  )}
                  <Button asChild>
                    <Link href="/create">
                      <Gavel className="size-4" aria-hidden="true" />
                      Host one
                    </Link>
                  </Button>
                </div>
              }
            />
          </div>
        ) : (
          (rooms ?? []).map((room, i) => <RoomCard key={room.code} room={room} index={i} onReport={() => setReportFor(room)} />)
        )}
      </div>

      <ReportDialog
        open={reportFor !== null}
        onOpenChange={(v) => !v && setReportFor(null)}
        code={reportFor?.code ?? ''}
        roomName={reportFor?.name}
      />
    </div>
  )
}

function RoomCard({ room, index, onReport }: { room: PublicRoom; index: number; onReport: () => void }) {
  const cta = ctaFor(room)
  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.035, 0.22), ease: [0.22, 1, 0.36, 1] }}
      className="ticket-edge card-lift mb-4 flex flex-col rounded-xl border border-border bg-card p-5 hover:border-line-strong hover:shadow-md hover:shadow-black/15 sm:mb-0"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-lg font-semibold" title={room.name}>
            {room.name}
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">Hosted by {room.hostName}</p>
        </div>
        <StatusPill status={room.status as RoomStatus} className="shrink-0" />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
        <Badge variant="secondary" className="font-condensed uppercase tracking-wider">
          {room.format}
        </Badge>
        <span className="tnum">
          {room.teamCount} of {room.maxTeams} teams
        </span>
        {room.spectatorCount > 0 && (
          <span className="inline-flex items-center gap-1 tnum">
            <Eye className="size-3.5" aria-hidden="true" />
            {room.spectatorCount} watching
          </span>
        )}
      </div>

      <div className="mt-auto flex items-center gap-2 pt-5">
        <Button asChild size="sm" variant={cta.variant} className="min-w-0 flex-1">
          <Link href={cta.href}>
            {cta.icon}
            <span className="truncate">{cta.label}</span>
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Report ${room.name} to the moderators`}
          onClick={onReport}
          className="shrink-0 text-muted-foreground hover:text-destructive"
        >
          <Flag className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </motion.article>
  )
}
