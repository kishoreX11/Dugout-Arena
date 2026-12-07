'use client'

/**
 * Tiny WebAudio sound kit for the auction room — no audio assets, just
 * synthesized blips. Respects the user's soundEffects preference (checked by
 * the caller) and lazily creates the AudioContext on first user gesture.
 */

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(freq: number, ms: number, type: OscillatorType, gain: number, delayMs = 0) {
  const ac = getCtx()
  if (!ac) return
  const t0 = ac.currentTime + delayMs / 1000
  const osc = ac.createOscillator()
  const g = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000)
  osc.connect(g).connect(ac.destination)
  osc.start(t0)
  osc.stop(t0 + ms / 1000 + 0.05)
}

export const sounds = {
  /** A rival raised the price. */
  bidTick() {
    tone(880, 90, 'sine', 0.06)
    tone(1320, 60, 'sine', 0.03, 40)
  },
  /** My bid was accepted. */
  bidAccepted() {
    tone(660, 80, 'sine', 0.06)
    tone(990, 110, 'sine', 0.05, 70)
  },
  /** The hammer fell — SOLD (gavel slam + celebratory trophy chime). */
  sold() {
    tone(196, 140, 'square', 0.07)
    tone(147, 220, 'triangle', 0.09, 90)
    tone(98, 320, 'sine', 0.10, 180)
    tone(523.25, 160, 'triangle', 0.05, 190)
    tone(659.25, 200, 'triangle', 0.05, 250)
    tone(783.99, 320, 'sine', 0.06, 310)
  },
  /** Unsold — the paddle goes quiet. */
  unsold() {
    tone(330, 120, 'sine', 0.05)
    tone(220, 160, 'sine', 0.05, 100)
  },
  /** Final countdown tick. */
  clockTick() {
    tone(1200, 40, 'sine', 0.035)
  },
  /** Nomination turn passed to me. */
  myTurn() {
    tone(523, 90, 'sine', 0.05)
    tone(784, 120, 'sine', 0.05, 90)
  },
}
