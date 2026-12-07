'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Pause,
  Play,
  RotateCcw,
  Share2,
  SkipBack,
  SkipForward,
} from 'lucide-react'
import { toast } from 'sonner'
import type { FranchiseDTO, PlayerDTO } from '@shared/types'
import type { ReplayScript } from '@/lib/replay'
import { Spotlight } from '@/components/room/live/spotlight'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PriceTag } from '@/components/price'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ReplayFeed } from './replay-feed'
import { ReplayLadder, type LadderRung } from './replay-ladder'
import { ReplaySideRail } from './replay-side-rail'
import { formatReplayClock, paceSteps, replayTotalMs } from './replay-time'

const SPEEDS = [0.5, 1, 2, 4] as const
const EMPTY_RUNGS: LadderRung[] = []

/** Everything the stage needs about the lot "under the hammer" right now. */
interface LotView {
  player: PlayerDTO | null
  lotNumber: number
  totalLots: number
  rungs: LadderRung[]
  leading: { amount: number; franchise: FranchiseDTO | null } | null
  outcome: { kind: 'SOLD'; price: number; franchise: FranchiseDTO | null } | { kind: 'UNSOLD' } | null
  basePrice: number
}

/**
 * The replay theater — a broadcast rerun of a finished auction. Pure
 * client-side playback over the replay script: a paced timeline (see
 * replay-time.ts), a requestAnimationFrame engine advancing `t`, and the
 * stage / feed / final-tables rail rendered from whatever moment `t` has
 * reached. No network, no persistence — the night runs back in the browser.
 */
export function ReplayTheater({
  script,
  startAtLot,
  roomCode,
}: {
  script: ReplayScript
  /** Share-link start: seek here (paused) on mount. /replay/CODE?lot=N */
  startAtLot?: number
  roomCode: string
}) {
  const reduce = useReducedMotion()
  const steps = script.steps
  const playersById = script.playersById
  const franchiseById = useMemo(
    () => new Map(script.franchises.map((f) => [f.id, f] as const)),
    [script.franchises]
  )

  // ── paced timeline (precomputed once) ──────────────────────────────────────
  const paced = useMemo(() => paceSteps(steps), [steps])
  const total = useMemo(() => replayTotalMs(paced), [paced])
  const lotOpens = useMemo(
    () => steps.map((s, i) => (s.kind === 'LOT_OPEN' ? i : -1)).filter((i) => i >= 0),
    [steps]
  )
  // Owning LOT_OPEN step index for every step (steps are lot-grouped).
  const lotOpenIndexOf = useMemo(() => {
    const arr: number[] = []
    let cur = -1
    steps.forEach((s, i) => {
      if (s.kind === 'LOT_OPEN') cur = i
      arr.push(cur)
    })
    return arr
  }, [steps])

  // ── playback state ─────────────────────────────────────────────────────────
  // Share-links may pin a starting lot (?lot=N): the clock begins at that
  // lot's opening moment, paused — the viewer presses play when ready.
  const startT = useMemo(() => {
    if (!startAtLot) return 0
    const idx = steps.findIndex((s) => s.kind === 'LOT_OPEN' && s.seq === startAtLot)
    return idx >= 0 ? (paced[idx] ?? 0) : 0
    // script is immutable for the page's lifetime; startAtLot never changes
  }, [startAtLot])
  const [t, setT] = useState(startT)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<number>(1)
  const [followNonce, setFollowNonce] = useState(0)
  const tRef = useRef(startT)
  const speedRef = useRef(1)
  const scrubbingRef = useRef(false)

  const seek = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(total, Math.round(next)))
      tRef.current = clamped
      setT(clamped)
    },
    [total]
  )
  const userSeek = useCallback(
    (next: number) => {
      seek(next)
      setFollowNonce((n) => n + 1) // snap the feed to the seek point
    },
    [seek]
  )

  // The engine: rAF advances `t` by dt × speed while playing. Long stalls
  // (hidden tabs) are dropped rather than fast-forwarded; scrubbing the
  // timeline freezes advancement until the pointer lets go.
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(now - last, 250)
      last = now
      if (!scrubbingRef.current) {
        const next = tRef.current + dt * speedRef.current
        if (next >= total) {
          tRef.current = total
          setT(total)
          setPlaying(false)
          return // the night is over
        }
        tRef.current = next
        setT(next)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, total])

  const togglePlay = useCallback(() => {
    if (!playing && tRef.current >= total) seek(0) // play at the end → rewind
    setPlaying((p) => !p)
  }, [playing, total, seek])

  const restart = useCallback(() => {
    seek(0)
    setFollowNonce((n) => n + 1)
    setPlaying(true)
  }, [seek])

  const onSpeedChange = useCallback((value: string) => {
    if (!value) return // radix single-toggle can deselect — keep the last speed
    const n = Number(value)
    if (Number.isFinite(n) && n > 0) {
      speedRef.current = n
      setSpeed(n)
    }
  }, [])

  // ── where are we? ──────────────────────────────────────────────────────────
  // Current step = last step whose paced time is <= t (binary search).
  const currentIdx = useMemo(() => {
    let lo = 0
    let hi = paced.length - 1
    let res = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if ((paced[mid] ?? 0) <= t) {
        res = mid
        lo = mid + 1
      } else {
        hi = mid - 1
      }
    }
    return res
  }, [paced, t])
  const visibleCount = currentIdx + 1
  const ended = total > 0 && t >= total && !playing

  const view = useMemo<LotView | null>(() => {
    if (currentIdx < 0 || currentIdx >= steps.length) return null
    const openIdx = lotOpenIndexOf[currentIdx] ?? -1
    if (openIdx < 0) return null
    const openStep = steps[openIdx]
    if (!openStep || openStep.kind !== 'LOT_OPEN') return null
    const player = playersById[openStep.playerId] ?? null
    const rungs: LadderRung[] = []
    for (let i = openIdx; i <= currentIdx; i++) {
      const s = steps[i]
      if (s && s.kind === 'BID') {
        rungs.push({ idx: i, amount: s.amount, franchise: franchiseById.get(s.franchiseId) ?? null })
      }
    }
    const step = steps[currentIdx]!
    const outcome: LotView['outcome'] =
      step.kind === 'LOT_SOLD'
        ? { kind: 'SOLD', price: step.price, franchise: franchiseById.get(step.franchiseId) ?? null }
        : step.kind === 'LOT_UNSOLD'
          ? { kind: 'UNSOLD' }
          : null
    const lastRung = rungs.length > 0 ? rungs[rungs.length - 1]! : null
    return {
      player,
      lotNumber: openStep.seq,
      totalLots: lotOpens.length,
      rungs,
      leading: lastRung ? { amount: lastRung.amount, franchise: lastRung.franchise } : null,
      outcome,
      basePrice: player?.basePrice ?? 0,
    }
  }, [currentIdx, lotOpenIndexOf, steps, playersById, franchiseById, lotOpens])

  // Copy a share-link that starts the replay at the lot under the hammer.
  const shareFromLot = useCallback(async () => {
    const lot = view?.lotNumber
    if (!lot) return
    const url = `${window.location.origin}/replay/${roomCode}?lot=${lot}`
    try {
      await navigator.clipboard.writeText(url)
      toast.success(`Link copied — starts at lot ${lot}`)
    } catch {
      // clipboard permission denied (headless / insecure context)
      toast.error(`Copy this link: ${url}`)
    }
  }, [roomCode, view?.lotNumber])

  // ── lot skips ──────────────────────────────────────────────────────────────
  const lastLotOpenIdx = lotOpens.length > 0 ? lotOpens[lotOpens.length - 1]! : -1
  const hasNextLot = currentIdx < lastLotOpenIdx
  const hasPrevLot = useMemo(() => {
    if (currentIdx <= 0) return false
    const cur = steps[currentIdx]
    if (cur?.kind === 'LOT_OPEN') return lotOpens.some((i) => i < currentIdx)
    return lotOpens.some((i) => i <= currentIdx)
  }, [currentIdx, lotOpens, steps])

  const seekToStep = useCallback(
    (idx: number) => {
      if (idx >= 0 && idx < paced.length) userSeek(paced[idx] ?? 0)
    },
    [paced, userSeek]
  )
  const nextLot = useCallback(() => {
    const next = lotOpens.find((i) => i > currentIdx)
    if (next !== undefined) userSeek(paced[next] ?? 0)
  }, [lotOpens, currentIdx, paced, userSeek])
  const prevLot = useCallback(() => {
    const cur = currentIdx >= 0 ? steps[currentIdx] : null
    const candidates =
      cur?.kind === 'LOT_OPEN'
        ? lotOpens.filter((i) => i < currentIdx)
        : lotOpens.filter((i) => i <= currentIdx)
    const target = candidates.length > 0 ? candidates[candidates.length - 1]! : null
    userSeek(target !== null ? (paced[target] ?? 0) : 0)
  }, [currentIdx, lotOpens, paced, steps, userSeek])

  // ── keyboard control: Space/K play · ←/, and →/. step a moment · N/P lots ·
  //    R restart. Skipped while typing in a field and while any modifier is
  //    held (no hijacking browser or OS shortcuts).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) {
        return
      }
      switch (e.key) {
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault()
          togglePlay()
          break
        case 'ArrowLeft':
        case ',':
          if (currentIdx > 0) {
            e.preventDefault()
            seekToStep(currentIdx - 1)
          }
          break
        case 'ArrowRight':
        case '.':
          if (currentIdx < steps.length - 1) {
            e.preventDefault()
            seekToStep(currentIdx + 1)
          }
          break
        case 'n':
        case 'N':
          if (hasNextLot) {
            e.preventDefault()
            nextLot()
          }
          break
        case 'p':
        case 'P':
          if (hasPrevLot) {
            e.preventDefault()
            prevLot()
          }
          break
        case 'r':
        case 'R':
          e.preventDefault()
          restart()
          break
        default:
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [currentIdx, steps.length, hasNextLot, hasPrevLot, togglePlay, seekToStep, nextLot, prevLot, restart])


  // ── stable stage elements (identity-memoised: they only change per step,
  //    not per animation frame) ───────────────────────────────────────────────
  const player = view?.player ?? null
  const spotlightEl = useMemo(
    () => (player ? <Spotlight player={player} /> : null),
    [player]
  )
  const rungs = view?.rungs ?? EMPTY_RUNGS
  const basePrice = view?.basePrice ?? 0
  const ladderEl = useMemo(() => <ReplayLadder rungs={rungs} basePrice={basePrice} />, [rungs, basePrice])
  const feedEl = useMemo(
    () => (
      <ReplayFeed
        steps={steps}
        paced={paced}
        visibleCount={Math.max(0, visibleCount)}
        currentIdx={currentIdx}
        playing={playing}
        followSignal={followNonce}
        playersById={playersById}
        franchiseById={franchiseById}
      />
    ),
    [steps, paced, visibleCount, currentIdx, playing, followNonce, playersById, franchiseById]
  )
  const railEl = useMemo(() => <ReplaySideRail script={script} />, [script])

  const cardState: string = ended
    ? 'ended'
    : (view?.outcome?.kind ?? (view ? 'live' : 'empty'))
  const bidCardEl = useMemo(() => {
    let inner: React.ReactNode
    if (ended) {
      inner = (
        <ReplayEndCard
          moments={steps.length}
          duration={formatReplayClock(total)}
          roomCode={script.room.code}
          onRestart={restart}
        />
      )
    } else if (!view) {
      inner = (
        <div className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
          Winding up the reel…
        </div>
      )
    } else if (view.outcome?.kind === 'SOLD') {
      inner = (
        <SoldCard
          player={view.player}
          price={view.outcome.price}
          franchise={view.outcome.franchise}
          lotNumber={view.lotNumber}
          totalLots={view.totalLots}
        />
      )
    } else if (view.outcome?.kind === 'UNSOLD') {
      inner = (
        <UnsoldCard player={view.player} lotNumber={view.lotNumber} totalLots={view.totalLots} />
      )
    } else {
      inner = <BiddingCard view={view} />
    }
    return (
      <motion.div
        key={`${view?.lotNumber ?? 0}-${cardState}`}
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      >
        {inner}
      </motion.div>
    )
  }, [ended, view, steps.length, total, script.room.code, restart, reduce, cardState])

  // ═══ render ════════════════════════════════════════════════════════════════
  return (
    <section role="region" aria-label="Replay theater" className="min-w-0">
      {/* ── controls bar (sticky under the site nav) ─────────────────────── */}
      <div className="sticky top-16 z-30 rounded-xl border bg-card/95 p-3 shadow-sm backdrop-blur sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={togglePlay}
            aria-label={playing ? 'Pause replay' : 'Play replay'}
            aria-keyshortcuts="Space"
            className="cta-glow size-12"
          >
            {playing ? (
              <Pause className="size-5" aria-hidden="true" />
            ) : (
              <Play className="size-5" aria-hidden="true" />
            )}
          </Button>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon"
              className="size-11"
              disabled={currentIdx <= 0}
              onClick={() => seekToStep(currentIdx - 1)}
              aria-label="Step back one moment"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="size-11"
              disabled={currentIdx >= steps.length - 1}
              onClick={() => seekToStep(currentIdx + 1)}
              aria-label="Step forward one moment"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              className="h-11 px-3"
              disabled={!hasPrevLot}
              onClick={prevLot}
              aria-label="Jump to the previous lot"
            >
              <SkipBack className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Prev lot</span>
            </Button>
            <Button
              variant="outline"
              className="h-11 px-3"
              disabled={!hasNextLot}
              onClick={nextLot}
              aria-label="Jump to the next lot"
            >
              <SkipForward className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Next lot</span>
            </Button>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {view && (
              <Button
                variant="outline"
                className="h-11 px-3"
                onClick={() => void shareFromLot()}
                aria-label="Copy a link that starts the replay at the current lot"
                title="Copy a link that starts here"
              >
                <Share2 className="size-4" aria-hidden="true" />
                <span className="hidden md:inline">Share from lot {view.lotNumber}</span>
              </Button>
            )}
            {ended && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-xs font-semibold text-gold">
                <Clapperboard className="size-3.5" aria-hidden="true" />
                Replay over
              </span>
            )}
            <ToggleGroup
              type="single"
              variant="outline"
              value={String(speed)}
              onValueChange={onSpeedChange}
              aria-label="Playback speed"
            >
              {SPEEDS.map((s) => (
                <ToggleGroupItem
                  key={s}
                  value={String(s)}
                  aria-label={`Play at ${s} times speed`}
                  className="h-11 min-w-11 px-2.5 font-display text-sm tnum"
                >
                  {s}×
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <span className="shrink-0 font-display text-sm font-semibold tnum">
            {formatReplayClock(t)} / {formatReplayClock(total)}
          </span>
          <input
            type="range"
            min={0}
            max={total}
            step={100}
            value={Math.min(t, total)}
            onChange={(e) => userSeek(Number(e.currentTarget.value))}
            onPointerDown={() => {
              scrubbingRef.current = true
            }}
            onPointerUp={() => {
              scrubbingRef.current = false
            }}
            onPointerCancel={() => {
              scrubbingRef.current = false
            }}
            aria-label="Seek through the replay"
            aria-valuetext={`${formatReplayClock(t)} of ${formatReplayClock(total)}`}
            className="seek h-11 min-w-0 flex-1 cursor-pointer"
            style={{ '--seek': `${total > 0 ? Math.round((Math.min(t, total) / total) * 100) : 0}%` } as React.CSSProperties}
          />
        </div>

        <p className="mt-1 hidden select-none font-condensed text-[0.6875rem] uppercase tracking-[0.12em] text-muted-foreground/80 lg:block">
          Keys — space play · ← → step · N P lots · R restart
        </p>
      </div>

      {/* ── stage · feed · final tables ─────────────────────────────────── */}
      <div className="mt-4 grid min-w-0 gap-6 sm:mt-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4 sm:space-y-6">
            {spotlightEl}
            <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_18rem]">
              {bidCardEl}
              {ladderEl}
            </div>
          </div>
          {feedEl}
        </div>
        {railEl}
      </div>
    </section>
  )
}

// ── stage cards ──────────────────────────────────────────────────────────────

function LotChip({ lotNumber, totalLots }: { lotNumber: number; totalLots: number }) {
  return (
    <span className="shrink-0 font-condensed text-xs font-semibold uppercase tracking-wider text-muted-foreground tnum">
      Lot {lotNumber} of {totalLots}
    </span>
  )
}

/** The lot is live — show the price on the floor and who holds the paddle. */
function BiddingCard({ view }: { view: LotView }) {
  const leading = view.leading
  return (
    <div className="rounded-xl border bg-card p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow text-muted-foreground">{leading ? 'Leading bid' : 'Opening price'}</p>
        <LotChip lotNumber={view.lotNumber} totalLots={view.totalLots} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <PriceTag
          lakh={leading ? leading.amount : view.basePrice}
          size="display"
          emphasize={!!leading}
        />
        {leading?.franchise && (
          <span className="inline-flex items-center gap-2 text-sm font-medium">
            <FranchiseCrest franchise={leading.franchise} size="sm" />
            {leading.franchise.name}
          </span>
        )}
      </div>
      {!leading && (
        <p className="mt-2 text-xs text-muted-foreground">
          No paddle up yet — the base price opens the floor.
        </p>
      )}
    </div>
  )
}

/** The hammer fell — gold, kin of the live room's SOLD flash. */
function SoldCard({
  player,
  price,
  franchise,
  lotNumber,
  totalLots,
}: {
  player: PlayerDTO | null
  price: number
  franchise: FranchiseDTO | null
  lotNumber: number
  totalLots: number
}) {
  return (
    <div className="rounded-xl border border-gold/40 bg-gold/10 p-4 text-center sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow text-muted-foreground">Hammer fall</span>
        <LotChip lotNumber={lotNumber} totalLots={totalLots} />
      </div>
      <p className="mt-2 font-display text-3xl font-bold tracking-tight text-gold sm:text-4xl">
        SOLD!
      </p>
      <p className="mt-1.5 font-display text-lg font-semibold sm:text-xl">
        {player?.name ?? 'A player'}
        <span className="font-normal text-muted-foreground"> goes to </span>
        {franchise?.name ?? '—'}
      </p>
      <div className="mt-2.5 flex items-center justify-center gap-2.5">
        {franchise && <FranchiseCrest franchise={franchise} size="md" />}
        <PriceTag lakh={price} size="xl" className="text-gold" />
      </div>
    </div>
  )
}

/** No hammer, no deal. */
function UnsoldCard({
  player,
  lotNumber,
  totalLots,
}: {
  player: PlayerDTO | null
  lotNumber: number
  totalLots: number
}) {
  return (
    <div className="rounded-xl border bg-muted/40 p-4 text-center sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow text-muted-foreground">Hammer fall</span>
        <LotChip lotNumber={lotNumber} totalLots={totalLots} />
      </div>
      <p className="mt-2 font-display text-2xl font-bold tracking-tight text-muted-foreground sm:text-3xl">
        UNSOLD
      </p>
      <p className="mt-1.5 text-sm text-muted-foreground">
        {player?.name ?? 'A player'} leaves the block — no hammer, no deal.
      </p>
    </div>
  )
}

/** The rerun has run its course. */
function ReplayEndCard({
  moments,
  duration,
  roomCode,
  onRestart,
}: {
  moments: number
  duration: string
  roomCode: string
  onRestart: () => void
}) {
  return (
    <div className="rounded-xl border border-gold/40 bg-gold/10 p-6 text-center" role="status">
      <Clapperboard className="mx-auto size-9 text-gold" aria-hidden="true" />
      <p className="mt-2 font-display text-2xl font-bold text-gold">That&rsquo;s the night.</p>
      <p className="mt-1.5 text-sm text-muted-foreground">
        {moments} moments in {duration} of rerun — the hammer is down.
      </p>
      <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
        <Button onClick={onRestart}>
          <RotateCcw className="size-4" aria-hidden="true" />
          Watch again
        </Button>
        <Button asChild variant="outline">
          <Link href={`/results/${roomCode}`}>
            Full results
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  )
}
