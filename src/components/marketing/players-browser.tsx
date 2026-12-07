'use client'

import { memo, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Search, SearchX } from 'lucide-react'
import type { PlayerDTO, PlayerRole } from '@shared/types'
import { PlayerAvatar } from '@/components/player-avatar'
import { EmptyState, RoleBadge } from '@/components/ui-bits'
import { PriceTag } from '@/components/price'
import { ControlledPlayerRecordDialog, PlayerRecordButton } from '@/components/marketing/player-record-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

const ROLE_BG: Record<PlayerRole, string> = {
  BATTER: 'bg-role-bat',
  BOWLER: 'bg-role-bowl',
  ALL_ROUNDER: 'bg-role-ar',
  WICKETKEEPER: 'bg-role-wk',
}

type RoleFilter = 'ALL' | PlayerRole
type NatFilter = 'ALL' | 'INDIAN' | 'OVERSEAS'
type StatusFilter = 'ALL' | 'MARQUEE' | 'CAPPED' | 'UNCAPPED'
type SortKey = 'rating' | 'base' | 'name' | 'runs' | 'wickets'

const ROLE_CHIPS: { value: RoleFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'BATTER', label: 'Bat' },
  { value: 'BOWLER', label: 'Bowl' },
  { value: 'ALL_ROUNDER', label: 'All-rounder' },
  { value: 'WICKETKEEPER', label: 'WK' },
]

const NAT_CHIPS: { value: NatFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'INDIAN', label: 'Indian' },
  { value: 'OVERSEAS', label: 'Overseas' },
]

const STATUS_CHIPS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'MARQUEE', label: 'Marquee' },
  { value: 'CAPPED', label: 'Capped' },
  { value: 'UNCAPPED', label: 'Uncapped' },
]

function Chip({
  active,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex min-h-11 items-center rounded-full border px-4 font-condensed text-sm uppercase tracking-wider transition-[color,background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97]',
        active
          ? 'border-primary bg-primary text-primary-foreground shadow-xs'
          : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

const PlayerCard = memo(function PlayerCard({
  player: p,
  onSelect,
}: {
  player: PlayerDTO
  onSelect: (p: PlayerDTO) => void
}) {
  return (
    <li className="player-card-perf card-lift rounded-xl border bg-card p-4 hover:border-primary/40 hover:shadow-md hover:shadow-black/15">
      <div className="flex items-start gap-3.5">
        <PlayerAvatar name={p.name} role={p.role} marquee={p.isMarquee} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="truncate font-display text-base font-semibold leading-tight">
              {p.name}
            </h3>
            <RoleBadge role={p.role} />
          </div>
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {p.nationality} · {p.battingStyle}
          </p>
          {p.bowlingStyle && (
            <p className="truncate text-xs text-muted-foreground">{p.bowlingStyle}</p>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-end justify-between gap-4 border-t border-border/70 pt-3.5">
        <div>
          <p className="font-condensed text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
            Base
          </p>
          <PriceTag lakh={p.basePrice} size="sm" className="mt-0.5 block" />
        </div>
        <div className="w-28 shrink-0 sm:w-32">
          <div className="flex items-baseline justify-between">
            <span className="font-condensed text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
              Rating
            </span>
            <span className="font-display text-sm font-bold tnum">{p.rating}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn('h-full rounded-full', ROLE_BG[p.role])}
              style={{ width: `${p.rating}%` }}
            />
          </div>
        </div>
      </div>

      <PlayerRecordButton playerName={p.name} onClick={() => onSelect(p)} />
    </li>
  )
})

export function PlayersBrowser({ players }: { players: PlayerDTO[] }) {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [role, setRole] = useState<RoleFilter>('ALL')
  const [nat, setNat] = useState<NatFilter>('ALL')
  const [status, setStatus] = useState<StatusFilter>('ALL')
  const [sort, setSort] = useState<SortKey>('rating')
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerDTO | null>(null)

  // Debounced search (~180 ms) + deferred values so filter controls stay instant.
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query), 180)
    return () => window.clearTimeout(t)
  }, [query])

  const deferredQuery = useDeferredValue(debounced)
  const deferredRole = useDeferredValue(role)
  const deferredNat = useDeferredValue(nat)
  const deferredStatus = useDeferredValue(status)
  const deferredSort = useDeferredValue(sort)

  const visible = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase()
    const list = players.filter((p) => {
      if (deferredRole !== 'ALL' && p.role !== deferredRole) return false
      if (deferredNat === 'INDIAN' && p.isOverseas) return false
      if (deferredNat === 'OVERSEAS' && !p.isOverseas) return false
      if (deferredStatus === 'MARQUEE' && !p.isMarquee) return false
      if (deferredStatus === 'CAPPED' && p.isCapped === false) return false
      if (deferredStatus === 'UNCAPPED' && p.isCapped !== false) return false
      if (q) {
        const hit =
          p.name.toLowerCase().includes(q) ||
          p.nationality.toLowerCase().includes(q) ||
          (p.shortName && p.shortName.toLowerCase().includes(q))
        if (!hit) return false
      }
      return true
    })
    const sorted = [...list]
    if (deferredSort === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name))
    } else if (deferredSort === 'base') {
      sorted.sort((a, b) => b.basePrice - a.basePrice || a.name.localeCompare(b.name))
    } else if (deferredSort === 'runs') {
      sorted.sort(
        (a, b) => (b.stats?.runs ?? 0) - (a.stats?.runs ?? 0) || a.name.localeCompare(b.name)
      )
    } else if (deferredSort === 'wickets') {
      sorted.sort(
        (a, b) => (b.stats?.wickets ?? 0) - (a.stats?.wickets ?? 0) || a.name.localeCompare(b.name)
      )
    } else {
      sorted.sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name))
    }
    return sorted
  }, [players, deferredQuery, deferredRole, deferredNat, deferredStatus, deferredSort])

  const filtersOn =
    query !== '' || role !== 'ALL' || nat !== 'ALL' || status !== 'ALL' || sort !== 'rating'

  function clearFilters() {
    setQuery('')
    setDebounced('')
    setRole('ALL')
    setNat('ALL')
    setStatus('ALL')
    setSort('rating')
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Controls */}
      <div className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              type="search"
              placeholder="Search players or nations…"
              aria-label="Search players"
              className="h-11 pl-10"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by role">
              {ROLE_CHIPS.map((c) => (
                <Chip key={c.value} active={role === c.value} onClick={() => setRole(c.value)}>
                  {c.label}
                </Chip>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by nationality">
              {NAT_CHIPS.map((c) => (
                <Chip key={c.value} active={nat === c.value} onClick={() => setNat(c.value)}>
                  {c.label}
                </Chip>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by classification">
              {STATUS_CHIPS.map((c) => (
                <Chip key={c.value} active={status === c.value} onClick={() => setStatus(c.value)}>
                  {c.label}
                </Chip>
              ))}
            </div>

            <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              <SelectTrigger aria-label="Sort players" className="h-11 w-[12.5rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="rating">Rating — high to low</SelectItem>
                <SelectItem value="base">Base price — high to low</SelectItem>
                <SelectItem value="runs">Runs — high to low</SelectItem>
                <SelectItem value="wickets">Wickets — high to low</SelectItem>
                <SelectItem value="name">Name — A to Z</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          <span className="font-display font-semibold tnum text-foreground">{visible.length}</span>{' '}
          of <span className="tnum">{players.length}</span> players
        </p>
      </div>

      {/* Grid */}
      {visible.length === 0 ? (
        <div className="mt-6 rounded-xl border bg-card">
          <EmptyState
            icon={SearchX}
            title="No players match"
            description="Try a different spelling, or loosen the filters a little."
            action={
              filtersOn ? (
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((p) => (
            <PlayerCard key={p.id} player={p} onSelect={setSelectedPlayer} />
          ))}
        </ul>
      )}

      <ControlledPlayerRecordDialog
        player={selectedPlayer}
        onOpenChange={(open) => !open && setSelectedPlayer(null)}
      />
    </div>
  )
}
