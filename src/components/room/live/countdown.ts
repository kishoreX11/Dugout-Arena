'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

/**
 * Authoritative-countdown ticker. All math uses server-synced time:
 * now() = Date.now() + serverOffset. Re-seats when the deadline target moves.
 */
export function useServerNow(serverOffset: number): number {
  const [now, setNow] = useState(() => Date.now() + serverOffset)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + serverOffset), 250)
    return () => clearInterval(t)
  }, [serverOffset])
  return now
}

export interface CountdownState {
  secondsLeft: number
  msLeft: number
  /** 0 → deadline reached, 1 → full window. */
  fraction: number
  urgency: 'calm' | 'warning' | 'critical'
}

export function countdownState(deadlineAt: number | null, windowMs: number, now: number): CountdownState {
  if (deadlineAt == null) return { secondsLeft: 0, msLeft: 0, fraction: 0, urgency: 'calm' }
  const msLeft = Math.max(0, deadlineAt - now)
  const secondsLeft = Math.ceil(msLeft / 1000)
  const fraction = windowMs > 0 ? Math.min(1, msLeft / windowMs) : 0
  const urgency = msLeft <= 5000 ? 'critical' : fraction <= 0.45 ? 'warning' : 'calm'
  return { secondsLeft, msLeft, fraction, urgency }
}

/**
 * Coarse urgency hook for BidStage — only triggers a re-render when the lot
 * crosses a threshold (calm → warning → critical → goingTwice → expired),
 * avoiding 4x/sec parent re-renders while the countdown ring animates locally.
 */
export interface AuctionUrgencyState {
  urgency: 'calm' | 'warning' | 'critical'
  goingTwice: boolean
  expired: boolean
}

function computeUrgency(deadlineAt: number | null, windowMs: number, now: number): AuctionUrgencyState {
  if (deadlineAt == null) return { urgency: 'calm', goingTwice: false, expired: false }
  const msLeft = Math.max(0, deadlineAt - now)
  const fraction = windowMs > 0 ? Math.min(1, msLeft / windowMs) : 0
  const urgency = msLeft <= 5000 ? 'critical' : fraction <= 0.45 ? 'warning' : 'calm'
  return {
    urgency,
    goingTwice: msLeft > 0 && msLeft <= 2000,
    expired: msLeft === 0,
  }
}

export function useAuctionUrgency(
  deadlineAt: number | null,
  windowMs: number,
  serverOffset: number,
  paused: boolean
): AuctionUrgencyState {
  const [state, setState] = useState<AuctionUrgencyState>(() =>
    computeUrgency(deadlineAt, windowMs, Date.now() + serverOffset)
  )

  useEffect(() => {
    const sync = () => {
      const next = computeUrgency(deadlineAt, windowMs, Date.now() + serverOffset)
      setState((prev) =>
        prev.urgency === next.urgency &&
        prev.goingTwice === next.goingTwice &&
        prev.expired === next.expired
          ? prev
          : next
      )
    }
    sync()
    if (deadlineAt == null || paused) return
    const id = window.setInterval(sync, 250)
    return () => window.clearInterval(id)
  }, [deadlineAt, windowMs, serverOffset, paused])

  return state
}

const subscribeDesktop = (cb: () => void) => {
  const mq = window.matchMedia('(min-width: 1024px)')
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const getDesktopSnapshot = () => window.matchMedia('(min-width: 1024px)').matches
const getDesktopServerSnapshot = () => true

/**
 * Matches Tailwind's `lg` breakpoint (1024px) so RoomClient only mounts one
 * layout tree on the client instead of duplicating every live panel in the DOM.
 */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribeDesktop, getDesktopSnapshot, getDesktopServerSnapshot)
}

/** Fires a callback once when a deadline passes (idempotent per deadline). */
export function useDeadlinePassed(deadlineAt: number | null, now: number, onPassed: () => void) {
  const lastDeadline = useRef<number | null>(null)
  const firedFor = useRef<number | null>(null)
  useEffect(() => {
    if (deadlineAt == null) return
    if (lastDeadline.current !== deadlineAt) {
      lastDeadline.current = deadlineAt
      firedFor.current = null
    }
    if (deadlineAt <= now && firedFor.current !== deadlineAt) {
      firedFor.current = deadlineAt
      onPassed()
    }
  }, [deadlineAt, now, onPassed])
}
