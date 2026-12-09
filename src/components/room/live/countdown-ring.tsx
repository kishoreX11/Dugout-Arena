'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { countdownState, type CountdownState } from './countdown'

/**
 * Broadcast-style countdown ring. Colours escalate: volt → gold → red pulse.
 */
export function CountdownRing({
  state,
  size = 96,
  label,
  className,
}: {
  state: CountdownState
  size?: number
  label?: string
  className?: string
}) {
  const stroke = size >= 80 ? 7 : 5
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const offset = c * (1 - state.fraction)

  const colorClass =
    state.urgency === 'critical'
      ? 'stroke-destructive'
      : state.urgency === 'warning'
        ? 'stroke-gold'
        : 'stroke-primary'

  return (
    <div
      className={cn('relative inline-flex items-center justify-center', className)}
      role="timer"
      aria-label={label ? `${label}: ${state.secondsLeft} seconds` : `${state.secondsLeft} seconds remaining`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className={cn(colorClass, 'transition-[stroke-dashoffset] duration-300 ease-linear', state.urgency === 'critical' && 'countdown-pulse')}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={cn(
            'font-display font-bold tnum leading-none',
            size >= 80 ? 'text-3xl' : 'text-lg',
            state.urgency === 'critical' ? 'text-destructive' : state.urgency === 'warning' ? 'text-gold' : 'text-foreground'
          )}
        >
          {state.fraction > 0 ? `0:${String(state.secondsLeft).padStart(2, '0')}` : '0:00'}
        </span>
        {label && size >= 80 && (
          <span className="eyebrow text-muted-foreground text-[0.5625rem] mt-1.5">{label}</span>
        )}
      </span>
    </div>
  )
}

/**
 * Self-contained rAF-driven live countdown ring for BidStage.
 * Animates the SVG progress circle directly via ref at display refresh rate
 * (when active and not paused/reduced-motion) while only triggering React
 * renders when integer seconds or urgency thresholds change.
 */
export function LiveCountdownRing({
  deadlineAt,
  windowMs,
  serverOffset,
  paused,
  lotId,
  bidSeq,
  extensionSeconds,
  soundOn,
  size = 110,
  label = 'hammer',
  className,
}: {
  deadlineAt: number | null
  windowMs: number
  serverOffset: number
  paused: boolean
  lotId?: string | null
  bidSeq?: number
  extensionSeconds?: number
  soundOn: boolean
  size?: number
  label?: string
  className?: string
}) {
  const reduceMotion = useReducedMotion()
  const stroke = size >= 80 ? 7 : 5
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r

  const arcRef = useRef<SVGCircleElement>(null)
  const lastTickSecond = useRef(-1)
  const prevRef = useRef<{ lotId: string | null; deadlineAt: number | null; bidSeq: number }>({
    lotId: lotId ?? null,
    deadlineAt,
    bidSeq: bidSeq ?? 0,
  })

  const [extendedBadge, setExtendedBadge] = useState<string | null>(null)
  const [snap, setSnap] = useState<CountdownState>(() =>
    countdownState(deadlineAt, windowMs, Date.now() + serverOffset)
  )

  // Detect server-confirmed soft-close timer extension on the same lot.
  useEffect(() => {
    const prev = prevRef.current
    const curLot = lotId ?? null
    const curSeq = bidSeq ?? 0
    let timer: ReturnType<typeof setTimeout> | undefined

    if (
      prev.lotId === curLot &&
      curLot !== null &&
      prev.deadlineAt !== null &&
      deadlineAt !== null &&
      deadlineAt > prev.deadlineAt + 400 &&
      curSeq > prev.bidSeq
    ) {
      const resetSec = Math.max(1, Math.round(windowMs / 1000))
      const text = `Reset ${resetSec}s`
      setExtendedBadge(text)
      timer = setTimeout(() => setExtendedBadge(null), 1600)
    }
    prevRef.current = { lotId: curLot, deadlineAt, bidSeq: curSeq }
    return () => {
      if (timer) clearTimeout(timer)
    }
  }, [deadlineAt, lotId, bidSeq, windowMs])

  // Drive SVG strokeDashoffset smoothly via rAF + sync discrete seconds state.
  useEffect(() => {
    let rafId = 0

    const syncFrame = () => {
      const now = Date.now() + serverOffset
      const st = countdownState(deadlineAt, windowMs, now)

      if (arcRef.current) {
        arcRef.current.style.strokeDashoffset = String(c * (1 - st.fraction))
      }

      setSnap((prev) =>
        prev.secondsLeft === st.secondsLeft &&
        prev.urgency === st.urgency &&
        (prev.fraction > 0) === (st.fraction > 0)
          ? prev
          : st
      )

      if (soundOn && !paused && st.secondsLeft <= 3 && st.secondsLeft > 0 && st.secondsLeft !== lastTickSecond.current) {
        lastTickSecond.current = st.secondsLeft
        void import('@/lib/sounds').then((m) => m.sounds.clockTick())
      } else if (st.secondsLeft > 3 || st.secondsLeft === 0) {
        lastTickSecond.current = -1
      }

      return st
    }

    const initial = syncFrame()
    if (deadlineAt == null || paused || initial.msLeft <= 0) {
      return
    }

    if (reduceMotion) {
      const interval = window.setInterval(syncFrame, 250)
      return () => window.clearInterval(interval)
    }

    const tick = () => {
      const st = syncFrame()
      if (st.msLeft > 0) {
        rafId = window.requestAnimationFrame(tick)
      }
    }
    rafId = window.requestAnimationFrame(tick)

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [deadlineAt, windowMs, serverOffset, paused, c, soundOn, reduceMotion])

  const colorClass =
    snap.urgency === 'critical'
      ? 'stroke-destructive'
      : snap.urgency === 'warning'
        ? 'stroke-gold'
        : 'stroke-primary'

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={cn('relative inline-flex items-center justify-center', className)}
        role="timer"
        aria-label={label ? `${label}: ${snap.secondsLeft} seconds` : `${snap.secondsLeft} seconds remaining`}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            className="stroke-muted"
          />
          <circle
            ref={arcRef}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - snap.fraction)}
            className={cn(colorClass, 'transition-[stroke] duration-300', snap.urgency === 'critical' && 'countdown-pulse')}
          />
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={cn(
              'font-display font-bold tnum leading-none transition-colors duration-200',
              size >= 80 ? 'text-3xl' : 'text-lg',
              snap.urgency === 'critical' ? 'text-destructive' : snap.urgency === 'warning' ? 'text-gold' : 'text-foreground'
            )}
          >
            {snap.fraction > 0 ? `0:${String(snap.secondsLeft).padStart(2, '0')}` : '0:00'}
          </span>
          {label && size >= 80 && (
            <span className="eyebrow text-muted-foreground text-[0.5625rem] mt-1.5">{label}</span>
          )}
        </span>
      </div>

      <div className="h-5 flex items-center justify-center">
        <AnimatePresence>
          {extendedBadge && (
            <motion.span
              key={extendedBadge}
              initial={reduceMotion ? false : { opacity: 0, y: -4, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -2 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center rounded-full border border-gold/40 bg-gold/15 px-2 py-0.5 font-condensed text-[0.6875rem] font-semibold uppercase tracking-wider text-gold"
            >
              {extendedBadge}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
