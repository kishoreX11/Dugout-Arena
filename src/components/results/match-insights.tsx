import { Gauge, Gem, Swords, Zap } from 'lucide-react'
import type { FranchiseDTO, PlayerRole } from '@shared/types'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PlayerAvatar } from '@/components/player-avatar'
import { PriceTag } from '@/components/price'
import { RoleBadge } from '@/components/ui-bits'
import { cn } from '@/lib/utils'

/**
 * Match Insights — the post-game "analysis desk" for the results page.
 *
 * Pure server component: the page derives every number from the same DB rows
 * that feed the timeline/squads (no extra queries, no client JS). Each card is
 * honest about thin data — the page hides the section entirely when nothing
 * went under the hammer.
 */

export interface InsightsWar {
  seq: number
  playerName: string
  role: PlayerRole
  bids: number
  outcome: 'SOLD' | 'UNSOLD'
  franchise: FranchiseDTO | null
  price: number | null
}

export interface InsightsSteal {
  seq: number
  playerName: string
  role: PlayerRole
  rating: number
  price: number
  franchise: FranchiseDTO | null
}

export interface MatchInsightsData {
  /** Franchise that placed the most bids across every lot (null when nobody bid). */
  busiest: { franchise: FranchiseDTO; bids: number } | null
  /** Lot with the most bids (only when ≥ 2 bids — a war needs a rival). */
  longestWar: InsightsWar | null
  /** Best rating-per-crore SOLD lot (null when nothing sold). */
  steal: InsightsSteal | null
  /** Bids per lot tempo reading (null when no lots). */
  tempo: { avg: number; lots: number; totalBids: number; character: string } | null
  /** One-sentence broadcast read of the night (null when no lots). */
  reading: string | null
}

const CARD = 'flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5'

function IconTile({ icon: Icon, className }: { icon: typeof Zap; className?: string }) {
  return (
    <span
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-lg',
        className
      )}
    >
      <Icon className="size-4.5" aria-hidden="true" />
    </span>
  )
}

function CardLabel({ children }: { children: string }) {
  return (
    <p className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
      {children}
    </p>
  )
}

export function MatchInsights({ data }: { data: MatchInsightsData }) {
  const { busiest, longestWar, steal, tempo, reading } = data

  return (
    <div className="mt-6 space-y-5">
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {busiest && (
          <li className={CARD}>
            <div className="flex items-center justify-between gap-2">
              <CardLabel>Busiest paddle</CardLabel>
              <IconTile icon={Zap} className="bg-primary/15 text-primary" />
            </div>
            <div className="flex items-center gap-3">
              <FranchiseCrest franchise={busiest.franchise} size="md" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-bold leading-tight">
                  {busiest.franchise.shortName}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {busiest.franchise.name}
                </p>
              </div>
            </div>
            <p className="mt-auto">
              <span className="font-display text-2xl font-bold tnum text-primary">
                {busiest.bids}
              </span>{' '}
              <span className="text-sm text-muted-foreground">
                bid{busiest.bids === 1 ? '' : 's'} raised — more than anyone at the table
              </span>
            </p>
          </li>
        )}

        {longestWar && (
          <li className={CARD}>
            <div className="flex items-center justify-between gap-2">
              <CardLabel>The longest war</CardLabel>
              <IconTile icon={Swords} className="bg-gold/15 text-gold" />
            </div>
            <div className="flex items-center gap-3">
              <PlayerAvatar name={longestWar.playerName} role={longestWar.role} size="md" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-bold leading-tight">
                  {longestWar.playerName}
                </p>
                <RoleBadge role={longestWar.role} />
              </div>
            </div>
            <p className="mt-auto">
              <span className="font-display text-2xl font-bold tnum text-gold">
                {longestWar.bids}
              </span>{' '}
              <span className="text-sm text-muted-foreground">
                {longestWar.bids === 1 ? 'bid' : 'bids'} before the{' '}
                {longestWar.outcome === 'SOLD' && longestWar.franchise ? (
                  <>
                    hammer —{' '}
                    <PriceTag lakh={longestWar.price ?? 0} size="sm" className="text-gold" /> to{' '}
                    {longestWar.franchise.shortName}
                  </>
                ) : (
                  <>host pulled the lot</>
                )}
              </span>
            </p>
          </li>
        )}

        {steal && (
          <li className={CARD}>
            <div className="flex items-center justify-between gap-2">
              <CardLabel>Steal of the night</CardLabel>
              <IconTile icon={Gem} className="bg-success/15 text-success" />
            </div>
            <div className="flex items-center gap-3">
              <PlayerAvatar name={steal.playerName} role={steal.role} size="md" />
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-bold leading-tight">
                  {steal.playerName}
                </p>
                <p className="text-xs text-muted-foreground">
                  rating {steal.rating} · best value per crore
                </p>
              </div>
            </div>
            <p className="mt-auto">
              <PriceTag lakh={steal.price} size="sm" className="text-success" />
              {steal.franchise && (
                <span className="ml-1.5 inline-flex items-center gap-1 text-sm text-muted-foreground align-middle">
                  <FranchiseCrest franchise={steal.franchise} size="sm" /> {steal.franchise.shortName}
                </span>
              )}
              <span className="block text-sm text-muted-foreground">
                {steal.franchise ? `${steal.franchise.name} walked away smiling` : 'The value buy of the night'}
              </span>
            </p>
          </li>
        )}

        {tempo && (
          <li className={CARD}>
            <div className="flex items-center justify-between gap-2">
              <CardLabel>Table tempo</CardLabel>
              <IconTile icon={Gauge} className="bg-muted text-muted-foreground" />
            </div>
            <p className="mt-auto">
              <span className="font-display text-3xl font-bold tnum">{tempo.avg.toFixed(1)}</span>{' '}
              <span className="text-sm text-muted-foreground">bids per lot</span>
            </p>
            <p className="text-sm text-muted-foreground">
              {tempo.character} — {tempo.lots} lot{tempo.lots === 1 ? '' : 's'}, {tempo.totalBids}{' '}
              bid{tempo.totalBids === 1 ? '' : 's'} in all.
            </p>
          </li>
        )}
      </ul>

      {reading && (
        <p className="rounded-xl border border-gold/30 bg-gold/5 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
          <span className="font-display font-semibold text-gold">The read:</span> {reading}
        </p>
      )}
    </div>
  )
}
