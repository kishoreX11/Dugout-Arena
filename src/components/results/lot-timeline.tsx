'use client'

import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown, TrendingUp } from 'lucide-react'
import type { FranchiseDTO, LotStatus, PlayerRole } from '@shared/types'
import { formatPrice } from '@shared/rules'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PriceTag } from '@/components/price'
import { RoleBadge } from '@/components/ui-bits'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

export interface TimelineBid {
  franchise: FranchiseDTO
  amount: number
}

export interface TimelineLot {
  seq: number
  playerName: string
  role: PlayerRole
  status: LotStatus
  franchise: FranchiseDTO | null
  price: number | null
  basePrice: number
  bidLadder: TimelineBid[]
}

/**
 * Results timeline with expandable per-lot bid ladders — the war, rung by rung.
 * Rows with at least one bid get a toggle on the bid count; expanding reveals
 * the escalation in story order (opening bid first, hammer last).
 */
export function LotTimeline({ lots }: { lots: TimelineLot[] }) {
  const [openSeq, setOpenSeq] = useState<number | null>(null)
  const reduceMotion = useReducedMotion()

  return (
    <div className="max-h-96 overflow-y-auto scroll-thin rounded-xl border bg-card">
      <Table>
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow>
            <TableHead className="w-12 text-right">#</TableHead>
            <TableHead>Player</TableHead>
            <TableHead className="hidden sm:table-cell">Role</TableHead>
            <TableHead className="w-14 text-right">Bids</TableHead>
            <TableHead className="text-right">Result</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lots.map((l) => {
            const hasLadder = l.bidLadder.length > 0
            const open = openSeq === l.seq
            return (
              <LotRowGroup
                key={l.seq}
                lot={l}
                hasLadder={hasLadder}
                open={open}
                reduceMotion={!!reduceMotion}
                onToggle={() => setOpenSeq(open ? null : l.seq)}
              />
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

function LotRowGroup({
  lot,
  hasLadder,
  open,
  reduceMotion,
  onToggle,
}: {
  lot: TimelineLot
  hasLadder: boolean
  open: boolean
  reduceMotion: boolean
  onToggle: () => void
}) {
  const winning = lot.bidLadder[lot.bidLadder.length - 1] ?? null
  const premium =
    lot.status === 'SOLD' && lot.price != null && lot.basePrice > 0
      ? Math.round(((lot.price - lot.basePrice) / lot.basePrice) * 100)
      : null

  return (
    <>
      <TableRow className={cn('row-hover', open && 'bg-muted/30')}>
        <TableCell className="text-right font-condensed text-muted-foreground tnum">
          {lot.seq}
        </TableCell>
        <TableCell className="max-w-40 truncate font-medium sm:max-w-none">
          {lot.playerName}
        </TableCell>
        <TableCell className="hidden sm:table-cell">
          <RoleBadge role={lot.role} />
        </TableCell>
        <TableCell className="text-right">
          {hasLadder ? (
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={open}
              aria-controls={`ladder-${lot.seq}`}
              aria-label={
                open
                  ? `Hide the ${lot.bidLadder.length}-bid war for ${lot.playerName}`
                  : `Show the ${lot.bidLadder.length}-bid war for ${lot.playerName}`
              }
              className={cn(
                'inline-flex min-h-8 items-center gap-1 rounded-md px-2 font-condensed text-sm font-semibold tnum transition-colors',
                'text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
              )}
            >
              {lot.bidLadder.length}
              <ChevronDown
                className={cn('size-3.5 transition-transform duration-200', open && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
          ) : (
            <span className="text-muted-foreground tnum">0</span>
          )}
        </TableCell>
        <TableCell className="text-right">
          {lot.status === 'SOLD' && lot.franchise ? (
            <span className="inline-flex items-center justify-end gap-1.5">
              <FranchiseCrest franchise={lot.franchise} size="sm" />
              <span className="hidden font-condensed text-xs uppercase tracking-wider text-muted-foreground md:inline">
                {lot.franchise.shortName}
              </span>
              <PriceTag lakh={lot.price ?? 0} size="sm" className="text-gold" />
            </span>
          ) : lot.status === 'UNSOLD' ? (
            <span className="text-sm text-muted-foreground">Unsold</span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm text-primary">
              <TrendingUp className="size-3.5" aria-hidden="true" />
              On the block
            </span>
          )}
        </TableCell>
      </TableRow>

      <AnimatePresence initial={false}>
        {open && hasLadder && (
          <motion.tr
            key={`l-${lot.seq}`}
            id={`ladder-${lot.seq}`}
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden hover:bg-transparent"
          >
            <TableCell colSpan={5} className="border-b border-border/70 bg-muted/30 p-0">
              <div className="px-4 py-4 sm:px-6">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="eyebrow text-muted-foreground">
                    The {lot.bidLadder.length === 1 ? 'single bid' : `war — ${lot.bidLadder.length} bids`}
                  </p>
                  {lot.status === 'SOLD' && lot.price != null && winning && (
                    <p className="text-xs text-muted-foreground tnum">
                      {formatPrice(lot.basePrice)} base{' '}
                      {premium != null && premium > 0 ? (
                        <span className="text-gold font-semibold">→ +{premium}% over base</span>
                      ) : (
                        <span>→ at base price</span>
                      )}
                    </p>
                  )}
                </div>

                <ol className="relative mt-3 space-y-2.5 pl-6 sm:max-w-md">
                  {/* rail */}
                  <span
                    className="absolute bottom-1.5 left-[7px] top-1.5 w-px bg-border"
                    aria-hidden="true"
                  />
                  {lot.bidLadder.map((bid, i) => {
                    const isWinning = lot.status === 'SOLD' && i === lot.bidLadder.length - 1
                    const isOpening = i === 0
                    return (
                      <li key={`${bid.franchise.id}-${i}`} className="relative flex items-center gap-2.5">
                        <span
                          className={cn(
                            'absolute -left-6 top-1/2 size-[9px] -translate-y-1/2 rounded-full border-2',
                            isWinning ? 'border-gold bg-gold' : 'border-card'
                          )}
                          style={isWinning ? undefined : { backgroundColor: bid.franchise.primaryColor }}
                          aria-hidden="true"
                        />
                        <FranchiseCrest franchise={bid.franchise} size="sm" />
                        <span
                          className={cn(
                            'font-condensed text-xs font-semibold uppercase tracking-wider',
                            isWinning ? 'text-gold' : 'text-muted-foreground'
                          )}
                        >
                          {bid.franchise.shortName}
                        </span>
                        <PriceTag
                          lakh={bid.amount}
                          size="sm"
                          className={isWinning ? 'text-gold' : undefined}
                        />
                        {isOpening && !isWinning && (
                          <span className="text-[0.625rem] uppercase tracking-wider text-muted-foreground/70">
                            opening
                          </span>
                        )}
                        {isWinning && (
                          <span className="rounded-sm bg-gold/20 px-1.5 py-0.5 font-condensed text-[0.625rem] font-bold uppercase tracking-wider text-gold">
                            hammer
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ol>

                {lot.status === 'UNSOLD' && winning && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Bids stood at {formatPrice(winning.amount)} — but the host pulled the lot before
                    the hammer. No sale.
                  </p>
                )}
              </div>
            </TableCell>
          </motion.tr>
        )}
      </AnimatePresence>
    </>
  )
}
