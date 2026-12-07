import { FranchiseCrest } from '@/components/franchise-crest'
import { PriceTag } from '@/components/price'
import { cn } from '@/lib/utils'
import { formatPrice } from '@shared/rules'
import type { FranchiseDTO } from '@shared/types'

/**
 * Tale of the Tape — the broadcast head-to-head strip between the room's two
 * heaviest spenders. Pure server component; every number is derived from the
 * same lot/squad rows the rest of the results page uses.
 */

export interface TapeSide {
  franchise: FranchiseDTO
  spent: number
  remaining: number
  squadSize: number
  overseas: number
  /** Mean price per buy, null when the side bought nobody. */
  avgPrice: number | null
  biggestName: string | null
  biggestPrice: number | null
  bids: number
}

interface TapeRow {
  id: string
  label: string
  /** true when side `a` leads side `b` on this stat; no `leads` = neutral row. */
  leads?: (a: TapeSide, b: TapeSide) => boolean
  render: (s: TapeSide, side: 'left' | 'right') => React.ReactNode
}

function TapeValue({ children }: { children: React.ReactNode }) {
  return <span className="font-display text-base font-semibold tnum sm:text-lg">{children}</span>
}

export function TaleOfTheTape({ left, right }: { left: TapeSide; right: TapeSide }) {
  const rows: TapeRow[] = [
    {
      id: 'spent',
      label: 'Total spent',
      leads: (a, b) => a.spent > b.spent,
      render: (s) => <PriceTag lakh={s.spent} size="md" />,
    },
    {
      id: 'remaining',
      label: 'Purse remaining',
      leads: (a, b) => a.squadSize > 0 && a.remaining > b.remaining,
      render: (s) =>
        s.squadSize === 0 ? (
          <span className="text-sm text-muted-foreground">full purse</span>
        ) : (
          <TapeValue>{formatPrice(s.remaining)}</TapeValue>
        ),
    },
    {
      id: 'players',
      label: 'Players bought',
      leads: (a, b) => a.squadSize > b.squadSize,
      render: (s) => <TapeValue>{s.squadSize}</TapeValue>,
    },
    {
      id: 'avg',
      label: 'Avg price per buy',
      leads: (a, b) => a.avgPrice != null && (b.avgPrice == null || a.avgPrice > b.avgPrice),
      render: (s) =>
        s.avgPrice == null ? (
          <span className="text-sm text-muted-foreground">no buys</span>
        ) : (
          <TapeValue>{formatPrice(s.avgPrice)}</TapeValue>
        ),
    },
    {
      id: 'biggest',
      label: 'Biggest buy',
      leads: (a, b) => a.biggestPrice != null && (b.biggestPrice == null || a.biggestPrice > b.biggestPrice),
      render: (s, side) =>
        s.biggestPrice == null || !s.biggestName ? (
          <span className="text-sm text-muted-foreground">—</span>
        ) : (
          <span className={cn('flex min-w-0 flex-col gap-0.5', side === 'left' ? 'items-start' : 'items-end')}>
            <span className="max-w-36 truncate text-sm font-medium">{s.biggestName}</span>
            <span className="text-xs text-muted-foreground tnum">{formatPrice(s.biggestPrice)}</span>
          </span>
        ),
    },
    {
      id: 'overseas',
      label: 'Overseas stars',
      render: (s) => <TapeValue>{s.overseas}</TapeValue>,
    },
    {
      id: 'bids',
      label: 'Paddle raised',
      leads: (a, b) => a.bids > b.bids,
      render: (s) => (
        <TapeValue>
          {s.bids} <span className="font-condensed text-xs font-semibold uppercase tracking-wider text-muted-foreground">bid{s.bids === 1 ? '' : 's'}</span>
        </TapeValue>
      ),
    },
  ]

  return (
    <div className="overflow-hidden rounded-xl border bg-card" aria-label="Tale of the tape — head to head">
      {/* corner ribbons: each side's franchise color, honest presence not decoration */}
      <div className="flex h-1">
        <div className="h-full flex-1" style={{ backgroundColor: left.franchise.primaryColor }} />
        <div className="h-full w-16 shrink-0 bg-gold" />
        <div className="h-full flex-1" style={{ backgroundColor: right.franchise.primaryColor }} />
      </div>

      {/* header: the face-off */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border/70 px-4 py-5 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <FranchiseCrest franchise={left.franchise} size="md" />
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold leading-tight sm:text-base">{left.franchise.name}</p>
            <p className="truncate text-xs text-muted-foreground">{left.franchise.city}</p>
          </div>
        </div>
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-gold/70 bg-gold/10 font-display text-xs font-bold tracking-widest text-gold sm:size-12 sm:text-sm">
          VS
        </div>
        <div className="flex min-w-0 flex-row-reverse items-center gap-2.5 sm:gap-3">
          <FranchiseCrest franchise={right.franchise} size="md" />
          <div className="min-w-0 text-right">
            <p className="truncate font-display text-sm font-bold leading-tight sm:text-base">{right.franchise.name}</p>
            <p className="truncate text-xs text-muted-foreground">{right.franchise.city}</p>
          </div>
        </div>
      </div>

      {/* stat rows */}
      <div role="list" className="divide-y divide-border/70">
        {rows.map((row) => {
          const leftLeads = row.leads?.(left, right) ?? false
          const rightLeads = row.leads?.(right, left) ?? false
          return (
            <div
              key={row.id}
              role="listitem"
              className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-2.5 transition-colors hover:bg-muted/40 sm:gap-3 sm:px-6"
            >
              <div className={cn('min-w-0 text-left', leftLeads && 'text-gold', !leftLeads && 'text-muted-foreground')}>
                {row.render(left, 'left')}
              </div>
              <div className="px-1 text-center font-condensed text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {row.label}
              </div>
              <div className={cn('min-w-0 text-right', rightLeads && 'text-gold', !rightLeads && 'text-muted-foreground')}>
                {row.render(right, 'right')}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
