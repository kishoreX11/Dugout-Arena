/**
 * Dugout Arena — client-side API helper for the create/join/discovery flows.
 * Wraps fetch with typed ApiResult handling: callers always get either
 * `{ ok: true, data }` or `{ ok: false, error: { code, message } }` — never a throw.
 */
import type { ApiResult, RoomSummaryDTO } from '@shared/types'

/** Room summary as returned by GET /api/rooms (public list) — spectator count included. */
export type PublicRoom = RoomSummaryDTO & { spectatorCount: number }

/** Room summary as returned by GET /api/rooms/mine — with the caller's role/team
 *  and whether their seat is live at the table right now (`active`). */
export type MyRoom = RoomSummaryDTO & {
  role: string
  myFranchiseId: string | null
  active: boolean
}

async function request<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...((init?.headers as Record<string, string> | undefined) ?? {}),
      },
    })
    return (await res.json()) as ApiResult<T>
  } catch {
    return { ok: false, error: { code: 'NETWORK', message: 'Network hiccup — check your connection and try again' } }
  }
}

export function apiGet<T>(path: string): Promise<ApiResult<T>> {
  return request<T>(path, { cache: 'no-store' })
}

export function apiPost<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  return request<T>(path, { method: 'POST', body: JSON.stringify(body) })
}
