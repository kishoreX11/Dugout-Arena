/**
 * Dugout Arena engine — in-memory sliding-window rate limiter.
 *
 * Counts ATTEMPTS (not only successful ones) so malicious or buggy clients
 * can't spam the engine with invalid payloads. Keyed per socket id.
 */
export class SlidingWindowLimiter {
  private hits = new Map<string, number[]>()

  /** Record an attempt and return whether it is within the limit. */
  check(key: string, limit: number, windowMs: number): boolean {
    const now = Date.now()
    const arr = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs)
    arr.push(now)
    this.hits.set(key, arr)
    return arr.length <= limit
  }

  /** Drop all counters for a socket (call on disconnect). */
  forget(socketId: string): void {
    for (const key of [...this.hits.keys()]) {
      if (key.endsWith(`:${socketId}`)) this.hits.delete(key)
    }
  }
}

export const limiter = new SlidingWindowLimiter()
