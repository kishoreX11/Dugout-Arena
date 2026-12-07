'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { CalendarDays, ChevronRight, Crown, Gavel, History, Loader2, RefreshCw, Trophy } from 'lucide-react'
import type { FranchiseDTO, PlayerDTO, PlayerStatsDTO } from '@shared/types'
import { formatPrice } from '@shared/rules'
import { apiGet } from '@/components/flows/api'
import { PlayerAvatar, ROLE_BADGE } from '@/components/player-avatar'
import { PriceTag } from '@/components/price'
import { FranchiseCrest } from '@/components/franchise-crest'
import { RoleBadge, SampleDataNote } from '@/components/ui-bits'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

// ── API payload types (mirrors /api/players/[id]/history) ───────────────────

interface HistoryEntry {
  roomCode: string
  roomName: string
  format: 'MEGA' | 'MINI'
  roomStatus: string
  seq: number
  status: string
  soldTo: FranchiseDTO | null
  price: number | null
  bids: number
  dateMs: number
}

interface HistorySummary {
  underHammer: number
  sold: number
  unsold: number
  highest: { roomCode: string; roomName: string; franchise: FranchiseDTO; price: number } | null
  totalEarned: number
}

interface HistoryPayload {
  record: { entries: HistoryEntry[]; summary: HistorySummary }
}

const ROLE_BG: Record<PlayerDTO['role'], string> = {
  BATTER: 'bg-role-bat',
  BOWLER: 'bg-role-bowl',
  ALL_ROUNDER: 'bg-role-ar',
  WICKETKEEPER: 'bg-role-wk',
}

// ── stats renderer ──────────────────────────────────────────────────────────

function StatGrid({ stats }: { stats: PlayerStatsDTO }) {
  const cells: { label: string; value: string }[] = [
    { label: 'Matches', value: String(stats.matches) },
  ]
  if (stats.runs !== undefined) cells.push({ label: 'Runs', value: String(stats.runs) })
  if (stats.highestScore !== undefined) cells.push({ label: 'HS', value: String(stats.highestScore) })
  if (stats.battingAverage !== undefined)
    cells.push({ label: 'Bat avg', value: String(stats.battingAverage) })
  if (stats.strikeRate !== undefined) cells.push({ label: 'SR', value: String(stats.strikeRate) })
  if (stats.centuries !== undefined && stats.centuries > 0)
    cells.push({ label: '100s', value: String(stats.centuries) })
  if (stats.fifties !== undefined && stats.fifties > 0)
    cells.push({ label: '50s', value: String(stats.fifties) })
  if (stats.wickets !== undefined) cells.push({ label: 'Wickets', value: String(stats.wickets) })
  if (stats.economy !== undefined) cells.push({ label: 'Econ', value: String(stats.economy) })
  if (stats.bowlingAverage !== undefined)
    cells.push({ label: 'Bowl avg', value: String(stats.bowlingAverage) })
  if (stats.bestBowling !== undefined)
    cells.push({ label: 'BBI', value: String(stats.bestBowling) })
  if (stats.catches !== undefined) cells.push({ label: 'Catches', value: String(stats.catches) })
  if (stats.dismissals !== undefined)
    cells.push({ label: 'Dismissals', value: String(stats.dismissals) })

  return (
    <dl className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {cells.map((c) => (
        <div key={c.label} className="rounded-lg border bg-muted/40 px-2.5 py-2">
          <dt className="font-condensed text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
            {c.label}
          </dt>
          <dd className="mt-0.5 font-display text-sm font-bold tnum">{c.value}</dd>
        </div>
      ))}
    </dl>
  )
}

// ── record body (mounted only while the dialog is open) ────────────────────

function RecordBody({ playerId }: { playerId: string }) {
  const [data, setData] = useState<HistorySummary | null>(null)
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null)
  const [error, setError] = useState(false)
  const [retrying, setRetrying] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await apiGet<HistoryPayload>(`/api/players/${playerId}/history`)
      if (res.ok) {
        setData(res.data.record.summary)
        setEntries(res.data.record.entries)
      } else {
        setError(true)
      }
    } catch {
      // apiGet never throws; belt and braces.
      setError(true)
    } finally {
      setRetrying(false)
    }
  }, [playerId])

  useEffect(() => {
    void load()
  }, [load])

  if (error) {
    return (
      <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
        Couldn’t load the auction record.
        <button
          type="button"
          onClick={() => {
            setError(false)
            setRetrying(true)
            void load()
          }}
          className="ml-1 inline-flex items-center gap-1 font-medium text-primary hover:underline"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" /> Retry
        </button>
      </div>
    )
  }

  if (!error && (retrying || !data || !entries)) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading the record…
      </div>
    )
  }

  if (!data || !entries) return null // TS narrowing only — unreachable past the guards above

  if (data.underHammer === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-6 text-center">
        <p className="font-display text-sm font-semibold">Never been under the hammer</p>
        <p className="mt-1 text-xs text-muted-foreground">
          No room has nominated {`this player`} yet. Their record starts the first time a table calls their name.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* summary strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="font-condensed text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
            Rooms
          </p>
          <p className="mt-0.5 font-display text-lg font-bold tnum">{data.underHammer}</p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="font-condensed text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
            Sold / unsold
          </p>
          <p className="mt-0.5 font-display text-lg font-bold tnum">
            <span className="text-gold">{data.sold}</span>
            <span className="text-muted-foreground"> / {data.unsold}</span>
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="font-condensed text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
            Career earnings
          </p>
          <p className="mt-0.5">
            <PriceTag lakh={data.totalEarned} size="sm" />
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="font-condensed text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
            Highest sale
          </p>
          {data.highest ? (
            <p className="mt-0.5 flex items-center gap-1.5">
              <Crown className="size-3.5 shrink-0 text-gold" aria-hidden="true" />
              <span className="font-display text-sm font-bold text-gold tnum">
                {formatPrice(data.highest.price)}
              </span>
              <span className="truncate text-xs text-muted-foreground">{data.highest.roomName}</span>
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-muted-foreground">—</p>
          )}
        </div>
      </div>

      {/* entries */}
      <ul className="max-h-64 divide-y divide-border/70 overflow-y-auto scroll-thin rounded-lg border">
        {entries.map((e) => {
          const finished = e.roomStatus === 'COMPLETED' || e.roomStatus === 'CLOSED'
          const live = e.roomStatus === 'LIVE' || e.roomStatus === 'PAUSED'
          return (
            <li key={`${e.roomCode}-${e.seq}`} className="flex items-center gap-3 px-3.5 py-2.5">
              <span
                className={cn(
                  'shrink-0 rounded-md px-1.5 py-0.5 font-condensed text-[0.625rem] font-bold uppercase tracking-wider',
                  e.format === 'MEGA' ? 'bg-gold/15 text-gold' : 'bg-primary/15 text-primary'
                )}
              >
                {e.format === 'MEGA' ? 'Mega' : 'Mini'}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium leading-tight">
                  {finished ? (
                    <Link
                      href={`/results/${e.roomCode}`}
                      className="hover:text-primary hover:underline"
                    >
                      {e.roomName}
                    </Link>
                  ) : (
                    live ? (
                      <Link href={`/room/${e.roomCode}`} className="hover:text-primary hover:underline">
                        {e.roomName}
                      </Link>
                    ) : (
                      e.roomName
                    )
                  )}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground tnum">
                  <span className="font-display font-semibold tracking-[0.15em]">{e.roomCode}</span>
                  · lot {e.seq} · {e.bids} {e.bids === 1 ? 'bid' : 'bids'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {e.status === 'SOLD' && e.soldTo ? (
                  <>
                    <FranchiseCrest franchise={e.soldTo} size="sm" />
                    <span className="hidden font-condensed text-xs uppercase tracking-wider text-muted-foreground sm:inline">
                      {e.soldTo.shortName}
                    </span>
                    <PriceTag lakh={e.price ?? 0} size="sm" className="text-gold" />
                  </>
                ) : e.status === 'UNSOLD' ? (
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Unsold
                  </span>
                ) : (
                  <span className="text-xs font-medium uppercase tracking-wider text-primary">
                    On the block
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {data.highest && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <History className="size-3.5 shrink-0" aria-hidden="true" />
          Real play history — every room this player went under the hammer in.
        </p>
      )}
    </div>
  )
}

// ── dialog ──────────────────────────────────────────────────────────────────

export function PlayerRecordButton({
  playerName,
  onClick,
}: {
  playerName: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group/btn mt-3 inline-flex w-full min-h-11 items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3.5 font-condensed text-sm font-semibold uppercase tracking-wider text-muted-foreground transition-[color,border-color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-primary/50 hover:bg-muted/60 hover:text-foreground active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      aria-label={`Open the auction record for ${playerName}`}
    >
      <span className="inline-flex items-center gap-2">
        <History className="size-4" aria-hidden="true" />
        Auction record
      </span>
      <ChevronRight className="size-4 shrink-0 transition-transform duration-150 group-hover/btn:translate-x-0.5" aria-hidden="true" />
    </button>
  )
}

function PlayerRecordDialogInner({ player }: { player: PlayerDTO }) {
  return (
    <DialogContent className="max-h-[85vh] overflow-y-auto scroll-thin sm:max-w-lg">
      <DialogHeader>
        <div className="flex items-start gap-3.5 pr-6">
          <PlayerAvatar name={player.name} role={player.role} marquee={player.isMarquee} size="lg" />
          <div className="min-w-0 flex-1">
            <DialogTitle className="flex flex-wrap items-center gap-x-2 gap-y-1 text-left">
              <span className="font-display text-lg font-bold leading-tight">{player.name}</span>
              <RoleBadge role={player.role} />
            </DialogTitle>
            <DialogDescription className="mt-1 text-left">
              {player.nationality} · {player.battingStyle}
              {player.bowlingStyle ? ` · ${player.bowlingStyle}` : ''}
            </DialogDescription>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="inline-flex items-baseline gap-1.5">
                <span className="font-condensed text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
                  Base
                </span>
                <PriceTag lakh={player.basePrice} size="sm" />
              </span>
              <span className="inline-flex items-baseline gap-1.5">
                <span className="font-condensed text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
                  Rating
                </span>
                <span className="font-display text-sm font-bold tnum">{player.rating}</span>
                <span
                  className="ml-1 inline-block h-1.5 w-14 overflow-hidden rounded-full bg-muted align-middle"
                  aria-hidden="true"
                >
                  <span
                    className={cn('block h-full rounded-full', ROLE_BG[player.role])}
                    style={{ width: `${player.rating}%` }}
                  />
                </span>
              </span>
            </div>
          </div>
        </div>
      </DialogHeader>

      <div className="space-y-5">
        {player.stats && (
          <section aria-label="Illustrative stats">
            <p className="eyebrow text-muted-foreground">Career numbers</p>
            <div className="mt-2 space-y-2.5">
              <StatGrid stats={player.stats} />
              <SampleDataNote />
            </div>
          </section>
        )}

        <section aria-label="Auction record">
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow text-muted-foreground">Under the hammer</p>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Gavel className="size-3.5 text-gold" aria-hidden="true" />
              real room history
            </span>
          </div>
          <div className="mt-2.5">
            <RecordBody playerId={player.id} />
          </div>
        </section>
      </div>

      <div className="mt-1 flex items-center justify-between gap-2 border-t border-border pt-3">
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
          Records update as new auctions hammer players down.
        </p>
        <Button asChild size="sm" variant="ghost" className="shrink-0">
          <Link href="/records">
            <Trophy className="size-3.5" aria-hidden="true" />
            Hall of fame
          </Link>
        </Button>
      </div>
    </DialogContent>
  )
}

export function ControlledPlayerRecordDialog({
  player,
  onOpenChange,
}: {
  player: PlayerDTO | null
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={player !== null} onOpenChange={onOpenChange}>
      {player && <PlayerRecordDialogInner player={player} />}
    </Dialog>
  )
}

export function PlayerRecordDialog({ player }: { player: PlayerDTO }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="mt-3 inline-flex w-full min-h-11 items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3.5 font-condensed text-sm font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          aria-label={`Open the auction record for ${player.name}`}
        >
          <span className="inline-flex items-center gap-2">
            <History className="size-4" aria-hidden="true" />
            Auction record
          </span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </DialogTrigger>
      <PlayerRecordDialogInner player={player} />
    </Dialog>
  )
}
