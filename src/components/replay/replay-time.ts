import type { ReplayStep } from '@/lib/replay'

/**
 * Replay pacing + clock helpers.
 *
 * The replay script (src/lib/replay.ts) carries the raw, monotonic-clamped
 * epoch timestamps of the night as it actually ran. A raw wall-clock rerun of
 * those deltas can be unwatchable in two directions: hand-seeded rooms can
 * collapse a whole war into a few milliseconds, while real rooms hold long
 * stretches of nomination dead air. The theater therefore walks a PACED
 * timeline — a broadcast-rerun clock — derived once from the step order:
 *
 *   pacedGap = clamp(rawGap, MIN_STEP_GAP_MS, MAX_STEP_GAP_MS)
 *
 * Step ORDER always comes from the script (never re-sorted here); only the
 * gaps between moments are normalised. Real bid wars keep their rhythm,
 * collapsed timestamps get breathing room, and long silences between lots are
 * trimmed to a broadcast-friendly beat. The visible clock (elapsed / total)
 * shows this paced time.
 */

/** Fastest the rerun will move between two moments (readable action). */
export const MIN_STEP_GAP_MS = 600
/** Longest hold the rerun will keep between two moments (dead air trimmed). */
export const MAX_STEP_GAP_MS = 4000
/** Linger time after the final step before the replay is "over". */
export const REPLAY_TAIL_MS = 2500

/** Paced replay-time (ms, first step at 0) for every step, in step order. */
export function paceSteps(steps: ReplayStep[]): number[] {
  const out: number[] = []
  let t = 0
  let prevRaw: number | null = null
  for (const step of steps) {
    if (prevRaw !== null) {
      t += Math.min(MAX_STEP_GAP_MS, Math.max(MIN_STEP_GAP_MS, step.at - prevRaw))
    }
    out.push(t)
    prevRaw = step.at
  }
  return out
}

/** Total paced duration of the rerun (last step + tail). */
export function replayTotalMs(paced: number[]): number {
  return paced.length > 0 ? (paced[paced.length - 1] ?? 0) + REPLAY_TAIL_MS : 0
}

/** "0:42" / "6:10" — broadcast clock, minutes unpadded, seconds padded. */
export function formatReplayClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`
}
