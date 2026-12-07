'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown, Tv } from 'lucide-react'
import type { FranchiseDTO, PlayerDTO } from '@shared/types'
import type { ReplayStep } from '@/lib/replay'
import { formatPrice } from '@shared/rules'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PriceTag } from '@/components/price'
import { formatReplayClock } from './replay-time'
import { cn } from '@/lib/utils'

/** One rung of an in-feed war ladder (same shape the stage ladder uses). */
interface FeedBid {
  franchise: FranchiseDTO | null
  amount: number
}

interface RowModel {
  idx: number
  kind: ReplayStep['kind']
  /** Paced replay clock at the moment ("0:42"). */
  time: string
  playerName: string | null
  basePrice: number | null
  franchise: FranchiseDTO | null
  amount: number | null
  price: number | null
  /** BID rows only — honest about the recorded escalation. */
  verb: string | null
  /** Terminal rows (SOLD/UNSOLD) only — the lot's bids in story order. */
  bids: FeedBid[] | null
}

interface ReplayFeedProps {
  steps: ReplayStep[]
  /** Paced replay-time (ms) per step — same array the theater engine walks. */
  paced: number[]
  /** Number of steps that have "happened" (current index + 1). */
  visibleCount: number
  currentIdx: number
  /** Live region only while actually playing — keeps seeks quiet. */
  playing: boolean
  /** Bumped by the theater on seeks so the feed snaps to the seek point. */
  followSignal: number
  playersById: Record<string, PlayerDTO>
  franchiseById: Map<string, FranchiseDTO>
}

/**
 * The night as it happened — a ticking feed of replay moments. Newest line at
 * the bottom, auto-scrolled while playing unless the reader has scrolled up to
 * pore over an earlier passage (bottom-proximity check, deliberately simple).
 * Terminal rows with bids carry an expandable war ladder (same visual language
 * as the results timeline): franchise-coloured rungs, opening tag, hammer chip.
 */
export function ReplayFeed({
  steps,
  paced,
  visibleCount,
  currentIdx,
  playing,
  followSignal,
  playersById,
  franchiseById,
}: ReplayFeedProps) {
  const reduce = useReducedMotion()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const followRef = useRef(true)

  // Row models for the whole night, computed once — rendering slices them.
  const rows = useMemo<RowModel[]>(() => {
    const out: RowModel[] = []
    let prevBidAmount: number | null = null
    let lotBids: FeedBid[] = []
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i]!
      const time = formatReplayClock(paced[i] ?? 0)
      switch (step.kind) {
        case 'LOT_OPEN': {
          const player = playersById[step.playerId] ?? null
          prevBidAmount = null
          lotBids = []
          out.push({
            idx: i,
            kind: step.kind,
            time,
            playerName: player?.name ?? null,
            basePrice: player?.basePrice ?? null,
            franchise: null,
            amount: null,
            price: null,
            verb: null,
            bids: null,
          })
          break
        }
        case 'BID': {
          // Real escalation reads "raises to"; hand-seeded rooms whose recorded
          // bids don't climb get the plain, still-honest "bids".
          const verb =
            prevBidAmount === null
              ? 'opens the bidding at'
              : step.amount > prevBidAmount
                ? 'raises to'
                : 'bids'
          prevBidAmount = step.amount
          const bid: FeedBid = { franchise: franchiseById.get(step.franchiseId) ?? null, amount: step.amount }
          lotBids.push(bid)
          out.push({
            idx: i,
            kind: step.kind,
            time,
            playerName: null,
            basePrice: null,
            franchise: bid.franchise,
            amount: step.amount,
            price: null,
            verb,
            bids: null,
          })
          break
        }
        case 'LOT_SOLD': {
          const player = playersById[step.playerId] ?? null
          out.push({
            idx: i,
            kind: step.kind,
            time,
            playerName: player?.name ?? null,
            basePrice: null,
            franchise: franchiseById.get(step.franchiseId) ?? null,
            amount: null,
            price: step.price,
            verb: null,
            bids: [...lotBids],
          })
          break
        }
        case 'LOT_UNSOLD': {
          const player = playersById[step.playerId] ?? null
          out.push({
            idx: i,
            kind: step.kind,
            time,
            playerName: player?.name ?? null,
            basePrice: null,
            franchise: null,
            amount: null,
            price: null,
            verb: null,
            bids: [...lotBids],
          })
          break
        }
      }
    }
    return out
  }, [steps, paced, playersById, franchiseById])

  // Auto-scroll to the latest line while following (playing or fresh seek).
  useEffect(() => {
    const el = scrollRef.current
    if (el && followRef.current) el.scrollTop = el.scrollHeight
  }, [visibleCount, followSignal])

  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  }

  const visible = rows.slice(0, Math.max(0, visibleCount))

  return (
    <section
      aria-label="Replay event feed"
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card"
    >
      <header className="flex items-center justify-between border-b border-border/70 px-4 py-3">
        <h3 className="inline-flex items-center gap-2 font-display font-semibold">
          <Tv className="size-4 text-primary" aria-hidden="true" />
          As it happened
        </h3>
        <span className="text-xs text-muted-foreground tnum">
          {visible.length} / {rows.length} moments
        </span>
      </header>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        aria-live={playing ? 'polite' : 'off'}
        className="max-h-80 flex-1 overflow-y-auto scroll-thin p-2"
      >
        <ol className="space-y-1.5">
          {visible.map((row) => (
            <FeedRow key={row.idx} row={row} current={row.idx === currentIdx} reduce={!!reduce} />
          ))}
        </ol>
      </div>

      <p className="border-t border-border/70 px-4 py-2.5 text-[0.6875rem] leading-snug text-muted-foreground">
        Dead air between moments is trimmed — the clock is the rerun&rsquo;s, not the night&rsquo;s.
      </p>
    </section>
  )
}

function FeedRow({ row, current, reduce }: { row: RowModel; current: boolean; reduce: boolean }) {
  const highlight = current && (row.kind === 'LOT_OPEN' || row.kind === 'BID')
  const [open, setOpen] = useState(false)
  const hasWar = !!row.bids && row.bids.length > 0

  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'flex items-start gap-2.5 rounded-lg border px-2.5 py-2',
        row.kind === 'LOT_SOLD'
          ? 'border-gold/50 bg-gold/10'
          : row.kind === 'LOT_UNSOLD'
            ? 'border-dashed border-border bg-muted/20 text-muted-foreground'
            : highlight
              ? 'border-primary/40 bg-primary/5'
              : 'border-border/60 bg-background/40'
      )}
    >
      <span className="w-10 shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground tnum">
        {row.time}
      </span>
      <div className="min-w-0 flex-1">
        {row.kind === 'LOT_OPEN' && (
          <p className="text-sm">
            <span className="text-muted-foreground">On the block: </span>
            <span className="font-semibold">{row.playerName ?? 'A player'}</span>
            {row.basePrice != null && (
              <>
                <span className="text-muted-foreground"> — base </span>
                <PriceTag lakh={row.basePrice} size="sm" />
              </>
            )}
          </p>
        )}

        {row.kind === 'BID' && (
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
            {row.franchise && <FranchiseCrest franchise={row.franchise} size="sm" />}
            <span className="font-medium">{row.franchise?.name ?? 'A table'}</span>
            <span className="text-muted-foreground">{row.verb}</span>
            {row.amount != null && <PriceTag lakh={row.amount} size="sm" />}
          </p>
        )}

        {row.kind === 'LOT_SOLD' && (
          <p className="text-sm">
            <span className="font-display font-bold text-gold">SOLD!</span>{' '}
            <span className="font-semibold">{row.playerName ?? 'A player'}</span>
            <span className="text-muted-foreground"> → </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              {row.franchise && <FranchiseCrest franchise={row.franchise} size="sm" />}
              {row.franchise?.name ?? '—'}
            </span>
            <span className="text-muted-foreground"> for </span>
            {row.price != null && <PriceTag lakh={row.price} size="sm" className="text-gold" />}
          </p>
        )}

        {row.kind === 'LOT_UNSOLD' && (
          <p className="text-sm">
            <span className="font-display font-semibold">Unsold</span> — {row.playerName ?? 'a player'}{' '}
            leaves the block with no deal.
          </p>
        )}

        {hasWar && <WarDisclosure row={row} open={open} onToggle={() => setOpen((v) => !v)} reduce={reduce} />}
      </div>
    </motion.li>
  )
}

/**
 * The expandable per-lot war — mirrors the results-timeline ladder: a vertical
 * rail, franchise-coloured rungs in story order, opening tag on rung 1, hammer
 * chip on the winning rung (SOLD) or the honest "host pulled the lot" note
 * (UNSOLD with bids).
 */
function WarDisclosure({
  row,
  open,
  onToggle,
  reduce,
}: {
  row: RowModel
  open: boolean
  onToggle: () => void
  reduce: boolean
}) {
  const bids = row.bids ?? []
  const n = bids.length
  const winning = bids[n - 1] ?? null
  const label = row.playerName ?? 'this lot'

  return (
    <div className="mt-1.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`war-${row.idx}`}
        aria-label={open ? `Hide the ${n}-bid war for ${label}` : `Show the ${n}-bid war for ${label}`}
        className={cn(
          'inline-flex min-h-7 items-center gap-1 rounded-md px-1.5 -ml-1.5 font-condensed text-xs font-semibold tnum transition-colors',
          'text-muted-foreground hover:text-foreground hover:bg-muted',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
        )}
      >
        <ChevronDown className={cn('size-3.5 transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
        {n === 1 ? 'single bid' : `${n}-bid war`}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={`war-${row.idx}`}
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <ol className="relative mt-2 space-y-1.5 pl-5">
              {/* rail */}
              <span className="absolute bottom-1.5 left-[7px] top-1.5 w-px bg-border" aria-hidden="true" />
              {bids.map((bid, i) => {
                const isWinning = row.kind === 'LOT_SOLD' && i === n - 1
                const isOpening = i === 0
                return (
                  <li key={`${row.idx}-${i}`} className="relative flex items-center gap-2">
                    <span
                      className={cn(
                        'absolute -left-5 top-1/2 size-[9px] -translate-y-1/2 rounded-full border-2',
                        isWinning ? 'border-gold bg-gold' : 'border-card'
                      )}
                      style={isWinning ? undefined : bid.franchise ? { backgroundColor: bid.franchise.primaryColor } : undefined}
                      aria-hidden="true"
                    />
                    {bid.franchise && <FranchiseCrest franchise={bid.franchise} size="sm" />}
                    <span
                      className={cn(
                        'font-condensed text-xs font-semibold uppercase tracking-wider',
                        isWinning ? 'text-gold' : 'text-muted-foreground'
                      )}
                    >
                      {bid.franchise?.shortName ?? '—'}
                    </span>
                    <PriceTag lakh={bid.amount} size="sm" className={isWinning ? 'text-gold' : undefined} />
                    {isOpening && !isWinning && (
                      <span className="text-[0.625rem] uppercase tracking-wider text-muted-foreground/70">opening</span>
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

            {row.kind === 'LOT_UNSOLD' && winning && (
              <p className="mt-2 text-xs text-muted-foreground">
                Bids stood at {formatPrice(winning.amount)} — but the host pulled the lot before
                the hammer. No sale.
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
