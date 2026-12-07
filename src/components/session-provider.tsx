'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ApiResult, IdentityDTO } from '@shared/types'

interface SessionContextValue {
  identity: IdentityDTO | null
  loading: boolean
  refresh: () => Promise<void>
  rename: (displayName: string) => Promise<boolean>
  /** POST an auth action and refresh identity (login/register/logout). */
  auth: (action: 'login' | 'register' | 'logout', body?: Record<string, unknown>) => Promise<ApiResult<IdentityDTO>>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [identity, setIdentity] = useState<IdentityDTO | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/session', { cache: 'no-store' })
      const json = (await res.json()) as ApiResult<IdentityDTO>
      if (json.ok) setIdentity(json.data)
    } catch {
      // Leave previous identity; the UI treats null+!loading as offline guest.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const rename = useCallback(async (displayName: string) => {
    const res = await fetch('/api/session', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ displayName }),
    })
    const json = (await res.json()) as ApiResult<{ displayName: string }>
    if (json.ok) {
      setIdentity((prev) => (prev ? { ...prev, displayName: json.data.displayName } : prev))
      return true
    }
    return false
  }, [])

  const auth = useCallback(
    async (action: 'login' | 'register' | 'logout', body?: Record<string, unknown>) => {
      const res = await fetch(`/api/auth/${action}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      })
      const json = (await res.json()) as ApiResult<IdentityDTO>
      if (json.ok) setIdentity(json.data)
      return json
    },
    []
  )

  return (
    <SessionContext.Provider value={{ identity, loading, refresh, rename, auth }}>
      {children}
    </SessionContext.Provider>
  )
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>')
  return ctx
}
