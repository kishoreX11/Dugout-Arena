import 'server-only'

/**
 * Tiny in-memory sliding-window rate limiter. Sufficient for a single-instance
 * deployment; swap for Redis in a multi-instance setup.
 */

const buckets = new Map<string, number[]>()

export function checkRate(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const arr = buckets.get(key) ?? []
  const recent = arr.filter((t) => now - t < windowMs)
  if (recent.length >= limit) {
    buckets.set(key, recent)
    return false
  }
  recent.push(now)
  buckets.set(key, recent)
  return true
}

// Periodic sweep so the map does not grow forever.
if (typeof setInterval !== 'undefined') {
  const timer = setInterval(() => {
    const now = Date.now()
    for (const [key, arr] of buckets) {
      const recent = arr.filter((t) => now - t < 60_000)
      if (recent.length === 0) buckets.delete(key)
      else buckets.set(key, recent)
    }
  }, 60_000)
  if (typeof timer === 'object' && 'unref' in timer) timer.unref()
}
