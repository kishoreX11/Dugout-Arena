let lastWarmAt = 0

/**
 * Fires a lightweight background handshake request to the hosted auction engine
 * so cold instances (e.g. Render free tier) start waking up while the user
 * fills out the room form or enters a room code.
 */
export function warmAuctionEngine(): void {
  if (typeof window === 'undefined') return
  const engineUrl = process.env.NEXT_PUBLIC_ENGINE_URL?.trim().replace(/\/+$/, '')
  if (!engineUrl) return

  const now = Date.now()
  if (now - lastWarmAt < 30_000) return
  lastWarmAt = now

  void fetch(`${engineUrl}/socket.io/?EIO=4&transport=polling`, {
    method: 'GET',
    mode: 'no-cors',
    cache: 'no-store',
  }).catch(() => {})
}
