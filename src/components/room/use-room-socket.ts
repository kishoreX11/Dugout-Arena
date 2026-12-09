'use client'

/**
 * Dugout Arena room socket hook — the client half of the auction engine contract.
 *
 * Connects through the gateway (NEVER a direct host:port), authenticates with
 * a short-lived ticket, receives the authoritative snapshot and patches it
 * from server broadcasts. Every mutation goes through acked events; the
 * server remains the single source of truth at all times.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import { warmAuctionEngine } from '@/lib/warm-engine'
import type {
  Ack,
  BidAck,
  ChatMessageDTO,
  ClientToServerEvents,
  LotDTO,
  PresenceDTO,
  RoomSnapshotDTO,
  RuntimeDTO,
  ServerToClientEvents,
  TeamStateDTO,
  ParticipantDTO,
  UpdateRulesInput,
} from '@shared/types'

export type ConnectionQuality = 'connecting' | 'connected' | 'reconnecting'

export interface FatalRoomError {
  code: string
  message: string
}

type PuSocket = Socket<ServerToClientEvents, ClientToServerEvents>

export function useRoomSocket(code: string) {
  const [snapshot, setSnapshot] = useState<RoomSnapshotDTO | null>(null)
  const [connection, setConnection] = useState<ConnectionQuality>('connecting')
  const [fatal, setFatal] = useState<FatalRoomError | null>(null)
  const [closedReason, setClosedReason] = useState<string | null>(null)
  const [serverOffset, setServerOffset] = useState(0)

  const socketRef = useRef<PuSocket | null>(null)
  const snapshotRef = useRef<RoomSnapshotDTO | null>(null)
  snapshotRef.current = snapshot

  // ── connect ────────────────────────────────────────────────────────────────
  useEffect(() => {
    let disposed = false
    let sock: PuSocket | null = null
    let retriedAuth = false
    let authBlocked = false

    async function fetchTicket(): Promise<string> {
      const res = await fetch('/api/socket/ticket', { method: 'POST', cache: 'no-store' })
      const json = (await res.json()) as { ok: boolean; data?: { ticket: string } }
      if (!json.ok || !json.data) throw new Error('no ticket')
      return json.data.ticket
    }

    async function connect() {
      warmAuctionEngine()
      let ticket = ''
      try {
        ticket = await fetchTicket()
      } catch {
        if (!disposed) setFatal({ code: 'TICKET_FAILED', message: 'Could not start a session — check your connection and reload.' })
        return
      }
      if (disposed) return

      const envEngineUrl = process.env.NEXT_PUBLIC_ENGINE_URL?.trim().replace(/\/+$/, '')
      const socketEndpoint =
        envEngineUrl ||
        (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
          ? `${window.location.protocol}//${window.location.hostname}:3003`
          : '/?XTransformPort=3003')

      sock = io(socketEndpoint, {
        auth: { ticket },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 800,
        reconnectionDelayMax: 4000,
        timeout: 20000,
      })
      socketRef.current = sock

      sock.on('connect', () => {
        setConnection('connected')
        // (Re)send hello for a full authoritative snapshot — also covers reconnects.
        sock?.timeout(15000).emit('room:hello', { code }, (err, resp: Ack) => {
          if (err) return
          if (resp && resp.ok === false) {
            setFatal({ code: resp.error?.code ?? 'ROOM_ERROR', message: resp.error?.message ?? 'Could not open this room' })
          }
        })
      })

      sock.on('room:error', (err) => {
        if (disposed) return
        if (err.code === 'AUTH_FAILED' && !retriedAuth) {
          retriedAuth = true
          void fetchTicket()
            .then((fresh) => {
              if (disposed || !sock) return
              sock.auth = { ticket: fresh }
              if (!sock.connected) sock.connect()
            })
            .catch(() => {
              authBlocked = true
              sock?.disconnect()
              setFatal({ code: err.code, message: err.message })
            })
          return
        }
        if (err.code === 'AUTH_FAILED' || !snapshotRef.current) {
          authBlocked = true
          sock?.disconnect()
          setFatal({ code: err.code, message: err.message })
        }
      })

      sock.on('disconnect', (reason) => {
        if (reason === 'io client disconnect' || authBlocked) return
        setConnection((c) => (c === 'connected' ? 'reconnecting' : c))
        // A server-side disconnect (engine restart / hot reload) does NOT
        // auto-reconnect in socket.io — bridge it manually so the room heals.
        if (reason === 'io server disconnect') {
          setTimeout(() => {
            if (!authBlocked && sock && socketRef.current === sock && !sock.connected) sock.connect()
          }, 600)
        }
      })

      sock.on('connect_error', () => {
        setConnection((c) => (c === 'connected' ? 'reconnecting' : c))
      })

      sock.on('room:state', (s: RoomSnapshotDTO) => {
        setServerOffset(s.serverTime - Date.now())
        setSnapshot(s)
      })

      sock.on('room:participants', ({ participants }: { participants: ParticipantDTO[] }) => {
        setSnapshot((prev) => (prev ? { ...prev, participants } : prev))
      })

      sock.on('room:joined', ({ myParticipantId, myFranchiseId, participants }) => {
        setSnapshot((prev) => (prev ? { ...prev, myParticipantId, myFranchiseId, participants } : prev))
      })

      sock.on('room:presence', (p: PresenceDTO) => {
        setSnapshot((prev) => (prev ? { ...prev, presence: p } : prev))
      })

      sock.on('teams:state', ({ teams }: { teams: TeamStateDTO[] }) => {
        setSnapshot((prev) => (prev ? { ...prev, teams } : prev))
      })

      sock.on('runtime:update', ({ runtime, serverTime, remainingPlayerIds }: { runtime: RuntimeDTO; serverTime: number; remainingPlayerIds?: string[] }) => {
        setServerOffset(serverTime - Date.now())
        setSnapshot((prev) => {
          if (!prev) return prev
          // New lot under the hammer (or back to nomination) → the ladder resets.
          const lotChanged = prev.runtime?.lot?.id !== runtime.lot?.id
          return {
            ...prev,
            runtime,
            bids: lotChanged ? [] : (prev.bids ?? []),
            // The pool shrinks each time a lot is created — keep the client's
            // remaining pool in lockstep with the engine (nomination picker data).
            remainingPlayerIds: remainingPlayerIds ?? prev.remainingPlayerIds,
          }
        })
      })

      sock.on('bid:new', (b) => {
        setSnapshot((prev) => {
          if (!prev?.runtime) return prev
          const bids = prev.bids ?? []
          const last = bids[bids.length - 1]
          // Bids strictly escalate within a lot — a replay (already covered by a
          // fresher snapshot) is recognised by not exceeding the last rung.
          const rung =
            b.lotId === prev.runtime.lot?.id && (!last || b.amount > last.amount)
              ? [...bids, { lotId: b.lotId, seq: bids.length + 1, amount: b.amount, franchiseId: b.franchiseId, participantId: b.participantId }]
              : bids
          return {
            ...prev,
            runtime: {
              ...prev.runtime,
              currentBid: { amount: b.amount, franchiseId: b.franchiseId, participantId: b.participantId },
              nextBidAmount: b.nextBidAmount,
              deadlineAt: b.deadlineAt,
            },
            bids: rung,
          }
        })
      })

      sock.on('lot:sold', ({ lot, teams, runtime, serverTime }) => {
        setServerOffset(serverTime - Date.now())
        setSnapshot((prev) => {
          if (!prev) return prev
          // During the flash the settled lot is still current — its ladder stays.
          const lotChanged = prev.runtime?.lot?.id !== runtime.lot?.id
          return { ...prev, teams, runtime, lots: upsertLot(prev.lots, lot), bids: lotChanged ? [] : (prev.bids ?? []) }
        })
      })

      sock.on('lot:unsold', ({ lot, runtime, serverTime }) => {
        setServerOffset(serverTime - Date.now())
        setSnapshot((prev) => {
          if (!prev) return prev
          const lotChanged = prev.runtime?.lot?.id !== runtime.lot?.id
          return { ...prev, runtime, lots: upsertLot(prev.lots, lot), bids: lotChanged ? [] : (prev.bids ?? []) }
        })
      })

      sock.on('chat:new', (m: ChatMessageDTO) => {
        setSnapshot((prev) => {
          if (!prev) return prev
          if (prev.chat.some((x) => x.id === m.id)) return prev
          return { ...prev, chat: [...prev.chat, m].slice(-100) }
        })
      })

      sock.on('room:closed', ({ reason }) => {
        setClosedReason(reason)
      })
    }

    void connect()
    const keepAlive = setInterval(() => {
      warmAuctionEngine()
    }, 4 * 60_000)
    return () => {
      disposed = true
      clearInterval(keepAlive)
      sock?.removeAllListeners()
      sock?.disconnect()
      socketRef.current = null
    }
  }, [code])

  // ── action helper ──────────────────────────────────────────────────────────
  // All engine events share the shape (payload, ack). We keep the loose cast in
  // ONE place; the typed action wrappers below keep call-sites honest.
  const emitAck = useCallback(async (ev: string, payload: object = {}): Promise<Ack> => {
    const sock = socketRef.current
    if (!sock || !sock.connected) {
      return { ok: false, error: { code: 'NOT_CONNECTED', message: 'Reconnecting to the auction — try again in a second.' } }
    }
    return new Promise<Ack>((resolve) => {
      ;(sock.timeout(10000) as any).emit(ev, payload, (err: unknown, resp: Ack) => {
        if (err) resolve({ ok: false, error: { code: 'TIMEOUT', message: 'The auction engine did not respond — try again.' } })
        else resolve(resp)
      })
    })
  }, [])

  const actions = useMemo(
    () => ({
      joinAs: (as: 'player' | 'spectator') => emitAck('room:join_request', { code, as }),
      selectTeam: (franchiseId: string) => emitAck('team:select', { franchiseId }),
      releaseTeam: () => emitAck('team:release', {}),
      toggleReady: () => emitAck('participant:toggle_ready', {}),
      updateRules: (rules: UpdateRulesInput) => emitAck('host:update_rules', { rules }),
      start: () => emitAck('host:start', {}),
      pause: () => emitAck('host:pause', {}),
      resume: () => emitAck('host:resume', {}),
      skipLot: () => emitAck('host:skip_lot', {}),
      kick: (participantId: string) => emitAck('host:kick', { participantId }),
      closeRoom: (reason?: string) => emitAck('host:close_room', reason ? { reason } : {}),
      nominate: (playerId: string) => emitAck('lot:nominate', { playerId }),
      bid: (lotId: string, amount: number, idempotencyKey: string) =>
        emitAck('bid:place', { lotId, amount, idempotencyKey }) as Promise<BidAck>,
      sendChat: (text: string) => emitAck('chat:send', { text }),
      leaveRoom: () => emitAck('room:leave_room', {}),
    }),
    [code, emitAck]
  )

  return { snapshot, connection, fatal, closedReason, serverOffset, actions }
}

function upsertLot(lots: LotDTO[], lot: LotDTO): LotDTO[] {
  const idx = lots.findIndex((l) => l.id === lot.id)
  if (idx === -1) return [...lots, lot].sort((a, b) => a.seq - b.seq)
  const next = [...lots]
  next[idx] = lot
  return next
}
