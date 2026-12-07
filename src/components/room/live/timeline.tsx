'use client'

import { memo, useMemo } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Hammer } from 'lucide-react'
import type { RoomSnapshotDTO } from '@shared/types'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PriceTag } from '@/components/price'
import { cn } from '@/lib/utils'

/**
 * Auction timeline — every lot in order, live lot highlighted, progress bar.
 */
export const Timeline = memo(function Timeline({ snapshot }: { snapshot: RoomSnapshotDTO }) {
  const reduceMotion = useReducedMotion()
  const { lots, remainingPlayerIds, franchises } = snapshot
  const franchiseById = useMemo(() => new Map(franchises.map((f) => [f.id, f])), [franchises])
  const playerById = useMemo(() => new Map(snapshot.poolPlayers.map((p) => [p.id, p])), [snapshot.poolPlayers])

  // Frozen pool = the true total (lots never return to the pool, so the
  // denominator is constant for the whole auction).
  const total = snapshot.poolPlayers.length || lots.length + remainingPlayerIds.length
  const done = lots.length
  const progressFraction = total > 0 ? Math.min(1, done / total) : 0

  const ordered = useMemo(() => [...lots].sort((a, b) => b.seq - a.seq), [lots])

  return (
    <section aria-label="Auction timeline" className="rounded-2xl border bg-card flex flex-col min-h-0">
      <div className="p-4 pb-3 border-b border-border/70">
        <div className="flex items-baseline justify-between">
          <h3 className="font-display font-semibold">Timeline</h3>
          <span className="text-xs text-muted-foreground tnum">{done}/{total} hammered</span>
        </div>
        <div className="mt-2.5 h-1.5 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total} aria-label="Auction progress">
          <div
            className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `scaleX(${progressFraction})` }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scroll-thin p-2 min-h-0 max-h-[38vh] lg:max-h-none">
        {ordered.length === 0 ? (
          <div className="text-center py-8 px-4">
            <Hammer className="mx-auto size-6 text-muted-foreground/60" />
            <p className="mt-2 text-sm text-muted-foreground">The first lot appears here once the auction starts.</p>
          </div>
        ) : (
          <ol className="space-y-1">
            <AnimatePresence initial={false}>
              {ordered.map((lot) => {
                const player = playerById.get(lot.playerId)
                const winner = lot.soldToFranchiseId ? franchiseById.get(lot.soldToFranchiseId) : null
                const isLive = lot.status === 'LIVE'
                return (
                  <motion.li
                    key={lot.id}
                    initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors duration-200',
                      isLive && 'bg-primary/10 border border-primary/30'
                    )}
                  >
                    <span className="text-xs text-muted-foreground tnum w-6 shrink-0 text-right" aria-label={`Lot ${lot.seq}`}>
                      {lot.seq}
                    </span>
                    {winner ? (
                      <FranchiseCrest franchise={winner} size="sm" />
                    ) : (
                      <span
                        className={cn(
                          'grid size-6 place-items-center rounded-full text-[0.625rem] font-bold shrink-0',
                          isLive ? 'bg-primary text-primary-foreground countdown-pulse' : 'bg-muted text-muted-foreground'
                        )}
                        aria-hidden="true"
                      >
                        {player?.name?.[0] ?? '?'}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className={cn('block truncate font-medium', lot.status === 'UNSOLD' && 'text-muted-foreground line-through decoration-muted-foreground/50')}>
                        {player?.name ?? 'Unknown'}
                      </span>
                      {lot.status === 'SOLD' && winner && (
                        <span className="block text-xs text-muted-foreground truncate">{winner.shortName}</span>
                      )}
                    </span>
                    {lot.status === 'SOLD' ? (
                      <PriceTag lakh={lot.soldPrice ?? 0} size="sm" compact className="shrink-0" />
                    ) : lot.status === 'UNSOLD' ? (
                      <span className="text-xs text-muted-foreground shrink-0">unsold</span>
                    ) : (
                      <span className="eyebrow text-primary shrink-0">live</span>
                    )}
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ol>
        )}
      </div>
    </section>
  )
})
