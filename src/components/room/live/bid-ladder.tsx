'use client'

import { memo, useMemo } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Layers } from 'lucide-react'
import type { FranchiseDTO, LotBidDTO, RoomSnapshotDTO, RuntimeDTO } from '@shared/types'
import { formatPrice } from '@shared/rules'
import { FranchiseCrest } from '@/components/franchise-crest'
import { cn } from '@/lib/utils'

/**
 * BidLadder — the live ladder panel under the bid stage. Newest rung first
 * (the current high bid leads in gold); my own franchise's rungs carry the
 * primary accent. Empty state names the opening price. Contract (r5-a):
 * props { runtime, snapshot }, max-h-40 scroll-thin, 0.25s entrance,
 * reduced-motion safe.
 */
export const BidLadder = memo(function BidLadder({ runtime, snapshot }: { runtime: RuntimeDTO; snapshot: RoomSnapshotDTO }) {
  const reduceMotion = useReducedMotion()
  const bids: LotBidDTO[] = snapshot.bids
  const franchiseById = useMemo(
    () => new Map<string, FranchiseDTO>(snapshot.franchises.map((f) => [f.id, f])),
    [snapshot.franchises]
  )
  const myFranchiseId = snapshot.myFranchiseId

  // newest first — the war reads top-down like a scoreboard
  const newestFirst = useMemo(() => [...bids].reverse(), [bids])

  return (
    <section
      aria-label="Bid ladder"
      className="rounded-2xl border bg-card p-4 sm:p-5"
    >
      <p className="eyebrow text-muted-foreground flex items-center gap-1.5">
        <Layers className="size-3.5" aria-hidden="true" />
        Bid ladder
        {bids.length > 0 && (
          <span className="font-condensed font-semibold tnum">— {bids.length} bid{bids.length === 1 ? '' : 's'}</span>
        )}
      </p>

      {bids.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-4 text-center text-sm text-muted-foreground">
          No bids yet — opening price {formatPrice(runtime.player?.basePrice ?? 0)}
        </p>
      ) : (
        <ol className="mt-3 max-h-40 space-y-1.5 overflow-y-auto scroll-thin pr-1" aria-label="Bids, newest first">
          <AnimatePresence initial={false}>
            {newestFirst.map((bid, i) => {
              const franchise = franchiseById.get(bid.franchiseId)
              const isLeading = i === 0
              const isMine = bid.franchiseId === myFranchiseId
              return (
                <motion.li
                  key={`${bid.lotId}-${bid.seq}`}
                  initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg border px-3 py-2',
                    isLeading ? 'border-gold/50 bg-gold/10' : 'border-border bg-muted/30',
                    isMine && !isLeading && 'border-primary/40'
                  )}
                  aria-current={isLeading ? 'step' : undefined}
                >
                  <span className="w-5 shrink-0 text-right font-condensed text-xs text-muted-foreground tnum">
                    {bids.length - i}
                  </span>
                  {franchise && <FranchiseCrest franchise={franchise} size="xs" />}
                  <span className={cn('min-w-0 flex-1 truncate text-sm', isMine && 'font-semibold')}>
                    {franchise?.shortName ?? '—'}
                    {isMine && <span className="ml-1.5 text-xs font-medium text-primary">you</span>}
                  </span>
                  <span
                    className={cn(
                      'font-display text-sm font-semibold tnum',
                      isLeading ? 'text-gold' : 'text-foreground'
                    )}
                  >
                    {formatPrice(bid.amount)}
                  </span>
                  {isLeading && (
                    <span className="rounded bg-gold/20 px-1.5 py-0.5 font-condensed text-[0.625rem] font-bold uppercase tracking-wider text-gold">
                      High
                    </span>
                  )}
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ol>
      )}
    </section>
  )
})
