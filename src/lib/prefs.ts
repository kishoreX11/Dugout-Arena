'use client'

/**
 * Dugout Arena — client-side preference store.
 *
 * Tiny on purpose: everything here is a *preference* (a default the room page
 * may read when the page mounts), never authoritative auction state. The room
 * page (Task 3) reads this via `usePrefs()`:
 *
 *   const { soundEffects, reduceMotion, chatVisible } = usePrefs()
 *
 * - `soundEffects` — whether bid ticks / gavel sounds play in live rooms.
 * - `chatVisible` — whether the chat panel starts open when entering a room.
 * - `reduceMotion` — 'system' honours the OS, 'on' forces reduced motion,
 *    'off' wants full motion. The room page treats 'on' as
 *    `prefers-reduced-motion` for its JS-driven animations.
 *
 * Persisted to localStorage under 'paddleup-prefs' via zustand/persist, so it
 * survives refreshes and works for guests (no account needed).
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type MotionPref = 'system' | 'on' | 'off'

export interface PrefsState {
  soundEffects: boolean
  reduceMotion: MotionPref
  chatVisible: boolean
  setSoundEffects: (v: boolean) => void
  setReduceMotion: (v: MotionPref) => void
  setChatVisible: (v: boolean) => void
}

export const PREFS_STORAGE_KEY = 'paddleup-prefs'

/** Resolved motion preference: 'on'/'off' map to a concrete boolean, 'system' → null (caller falls back to the media query). */
export function motionReduced(pref: MotionPref): boolean | null {
  if (pref === 'on') return true
  if (pref === 'off') return false
  return null
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      soundEffects: true,
      reduceMotion: 'system',
      chatVisible: true,
      setSoundEffects: (v) => set({ soundEffects: v }),
      setReduceMotion: (v) => set({ reduceMotion: v }),
      setChatVisible: (v) => set({ chatVisible: v }),
    }),
    {
      name: PREFS_STORAGE_KEY,
      version: 1,
    }
  )
)
