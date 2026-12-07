'use client'

import { motion, useReducedMotion } from 'framer-motion'
import type { FranchiseDTO } from '@shared/types'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PriceTag } from '@/components/price'
import { cn } from '@/lib/utils'

/** One rung of the current lot's ladder, in escalation (chronological) order. */
export interface LadderRung {
  /** Global step index — stable React key within the lot. */
  idx: number
  amount: number
  franchise: FranchiseDTO | null
}

/**
 * The replay's bid ladder for the lot under the hammer — deliberate kin of the
 * live room's BidLadder (src/components/room/live/bid-ladder.tsx): newest-first
 * rungs, the leading bid in gold, crests + short codes, max-h-40 scroll-thin.
 */
export function ReplayLadder({ rungs, basePrice }: { rungs: LadderRung[]; basePrice: number }) {
  const reduce = useReducedMotion()
  // The wire order is oldest → newest; the ladder reads newest-first.
  const newestFirst = [...rungs].reverse()

  return (
    <section aria-label="Replay bid ladder" className="rounded-xl border bg-card">
      <div className="flex items-baseline justify-between px-4 pb-2.5 pt-3.5">
        <h3 className="font-display font-semibold">Bid ladder</h3>
        <span className="text-xs text-muted-foreground tnum">
          {rungs.length === 1 ? '1 bid' : `${rungs.length} bids`}
        </span>
      </div>

      {newestFirst.length === 0 ? (
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 px-4 pb-4 text-sm text-muted-foreground">
          No bids yet — opening price{' '}
          <PriceTag lakh={basePrice} size="sm" className="text-foreground" />
        </p>
      ) : (
        <ol className="max-h-40 overflow-y-auto scroll-thin space-y-1.5 p-2">
          {newestFirst.map((rung, i) => {
            const leading = i === 0
            return (
              <motion.li
                key={rung.idx}
                initial={reduce ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg border px-2.5 py-2',
                  leading
                    ? 'border-gold/50 bg-gold/10'
                    : 'border-border/60 bg-background/40'
                )}
              >
                {rung.franchise && <FranchiseCrest franchise={rung.franchise} size="sm" />}
                <span
                  className={cn(
                    'font-condensed uppercase tracking-wide text-xs',
                    leading ? 'text-gold' : 'text-muted-foreground'
                  )}
                >
                  {rung.franchise?.shortName ?? '—'}
                </span>
                <PriceTag lakh={rung.amount} className={cn('ml-auto', leading && 'text-gold')} />
              </motion.li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
