'use client'

import { useMemo, useState } from 'react'
import { Search, UserRoundSearch } from 'lucide-react'
import type { PlayerDTO, PlayerRole } from '@shared/types'
import { formatPrice } from '@shared/rules'
import { PlayerAvatar } from '@/components/player-avatar'
import { RoleBadge } from '@/components/ui-bits'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CountdownRing } from './countdown-ring'
import { countdownState } from './countdown'
import { cn } from '@/lib/utils'

const ROLE_FILTERS: { id: PlayerRole | 'ALL'; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'BATTER', label: 'Bat' },
  { id: 'BOWLER', label: 'Bowl' },
  { id: 'ALL_ROUNDER', label: 'AR' },
  { id: 'WICKETKEEPER', label: 'WK' },
]

/**
 * Nomination picker — choose which player goes under the hammer next.
 */
export function NominationPicker({
  open,
  onOpenChange,
  remaining,
  autoPickBy,
  onNominate,
  deadlineAt,
  windowMs,
  now,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  remaining: PlayerDTO[]
  autoPickBy?: string
  onNominate: (playerId: string) => Promise<void>
  /** Server-clock nomination deadline while the dialog is open (null outside nomination). */
  deadlineAt: number | null
  /** Full nomination window in ms (for the ring fraction). */
  windowMs: number
  /** Server-synced clock (from room-client). */
  now: number
}) {
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<PlayerRole | 'ALL'>('ALL')
  const [busyId, setBusyId] = useState<string | null>(null)
  const cd = countdownState(deadlineAt, windowMs, now)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return remaining
      .filter((p) => (role === 'ALL' ? true : p.role === role))
      .filter((p) => (q ? p.name.toLowerCase().includes(q) || p.nationality.toLowerCase().includes(q) : true))
      .sort((a, b) => b.basePrice - a.basePrice || b.rating - a.rating)
  }, [remaining, search, role])

  async function nominate(id: string) {
    setBusyId(id)
    await onNominate(id)
    setBusyId(null)
    onOpenChange(false)
    setSearch('')
    setRole('ALL')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader className="sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:text-left">
          <div className="min-w-0 sm:pr-2">
            <DialogTitle className="font-display text-xl">Nominate a player</DialogTitle>
            <DialogDescription className="mt-1">
              {autoPickBy ?? 'Pick who goes under the hammer — bids start at base price.'}
            </DialogDescription>
          </div>
          {deadlineAt != null && (
            <div className="mt-3 sm:mt-0 shrink-0 flex flex-col items-center gap-1">
              <CountdownRing state={cd} size={72} label="auto pick" />
              <span className="eyebrow text-muted-foreground text-[0.5625rem]" aria-hidden="true">
                auto pick
              </span>
            </div>
          )}
        </DialogHeader>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search players…"
              className="pl-9"
              autoFocus
              aria-label="Search players"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by role">
          {ROLE_FILTERS.map((r) => (
            <button
              key={r.id}
              onClick={() => setRole(r.id)}
              aria-pressed={role === r.id}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                role === r.id ? 'border-primary bg-primary/15 text-primary' : 'border-border text-muted-foreground hover:text-foreground hover:border-foreground/30'
              )}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto scroll-thin -mx-1 px-1 space-y-1.5" role="listbox" aria-label="Available players">
          {filtered.length === 0 && (
            <div className="text-center py-10">
              <UserRoundSearch className="mx-auto size-7 text-muted-foreground/60" />
              <p className="mt-2 text-sm text-muted-foreground">No players match — try a different filter.</p>
            </div>
          )}
          {filtered.map((p) => (
            <button
              key={p.id}
              role="option"
              aria-selected={false}
              disabled={busyId !== null}
              onClick={() => void nominate(p.id)}
              className="w-full flex items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left hover:border-primary/40 hover:bg-primary/5 transition-colors disabled:opacity-50"
            >
              <PlayerAvatar name={p.name} role={p.role} marquee={p.isMarquee} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium truncate">{p.name}</span>
                <span className="block text-xs text-muted-foreground truncate">
                  {p.nationality} · rating {p.rating}
                  {p.isOverseas && ' · overseas'}
                </span>
              </span>
              <RoleBadge role={p.role} />
              <span className="font-display font-semibold tnum text-sm shrink-0">{formatPrice(p.basePrice)}</span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
