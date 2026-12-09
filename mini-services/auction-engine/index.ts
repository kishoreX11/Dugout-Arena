/**
 * PaddleUp — authoritative auction engine (Socket.IO) on port 3003.
 *
 * This process owns ALL live auction state transitions: nominations, timers,
 * bid validation, sales, purse/squad updates. The Next.js app and every
 * browser are untrusted clients; this engine + its database are the single
 * source of truth.
 *
 * Socket path MUST stay '/' (Caddy gateway forwards /?XTransformPort=3003).
 * Dependencies resolve from the ROOT node_modules (bun walks up). Run with
 * `bun run dev` (bun --hot index.ts) from this directory.
 *
 * Hot-reload strategy: bun --hot re-evaluates this module on every edit.
 * Re-creating the HTTP server each time races with the old listener
 * (EADDRINUSE / lost port), so the httpServer + Socket.IO server are created
 * ONCE and stashed on globalThis. Each reload only: tears down the previous
 * instance's handlers/timers/sweeps (via the teardown hook), re-registers the
 * connection handler, disconnects stale sockets (clients auto-reconnect into
 * the fresh instance) and re-runs boot (WAL + crash recovery re-arms all
 * auction timers from the database).
 */
import { createServer } from 'http'
import { createHash } from 'crypto'
import { Server } from 'socket.io'
import { db } from './db'
import { ctx, roomName, setIO, type IOServer, type PuSocket, type SocketData } from './context'
import { registerHandlers } from './handlers'
import { ensureRuntime } from './runtime'
import { runtimes, unloadRuntime } from './state'

const PORT = Number(process.env.PORT) || 3003
const CORS_ORIGIN = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
  : true

interface EngineGlobal {
  __puEngineTeardown?: () => void
  __puEngineHttpServer?: ReturnType<typeof createServer>
  __puEngineIO?: IOServer
}

const g = globalThis as unknown as EngineGlobal

// ── tear down the previous hot-reload instance (handlers, timers, sweeps) ────
if (typeof g.__puEngineTeardown === 'function') {
  try {
    g.__puEngineTeardown()
  } catch (e) {
    console.error('[engine] hot-reload teardown error:', e)
  }
}

// ── create (once) or reuse the persistent HTTP + Socket.IO server ────────────
let httpServer = g.__puEngineHttpServer
let io: IOServer

if (!httpServer || !g.__puEngineIO) {
  httpServer = createServer()
  // NOTE: Socket.IO is attached with path '/', which means it intercepts every
  // plain http request on this port — there is intentionally no REST surface.
  io = new Server(httpServer, {
    path: '/',
    cors: { origin: CORS_ORIGIN, methods: ['GET', 'POST'] },
    pingTimeout: 60000,
    pingInterval: 25000,
    maxHttpBufferSize: 1e6,
  })
  g.__puEngineHttpServer = httpServer
  g.__puEngineIO = io

  let listenRetries = 0
  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE' && listenRetries < 50) {
      listenRetries++
      setTimeout(() => {
        httpServer?.listen(PORT)
      }, 150)
      return
    }
    console.error('[engine] fatal listen error:', err)
  })
  httpServer.listen(PORT, () => {
    console.log(`[engine] Dugout Arena auction engine listening on :${PORT}`)
  })
} else {
  io = g.__puEngineIO
  // Drop handlers registered by the previous module instance.
  io.removeAllListeners('connection')
  // Fresh module instance → fresh registries; drop stale sockets so clients
  // reconnect and pick up the new handlers.
  io.sockets.sockets.forEach((s) => {
    s.disconnect(true)
  })
}

setIO(io)

function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex')
}

// ── connections + ticket auth ────────────────────────────────────────────────
io.on('connection', (socket: PuSocket) => {
  const data = socket.data as SocketData
  const ticket = (socket.handshake.auth as { ticket?: unknown } | undefined)?.ticket
  console.log(`[engine] ${new Date().toISOString()} connection received: ${socket.id}`)

  // Auth promise resolves to the sessionId (or null on failure). Handlers are
  // attached immediately and await this promise, so events emitted right after
  // connect are never dropped while the DB lookup is in flight.
  const authReady = (async (): Promise<string | null> => {
    try {
      if (typeof ticket !== 'string' || ticket.length < 16 || ticket.length > 256) return null
      const row = await db.socketTicket.findUnique({ where: { tokenHash: sha256(ticket) } })
      if (!row || row.expiresAt.getTime() <= Date.now()) return null
      return row.sessionId
    } catch (err) {
      console.error('[engine] socket ticket auth DB error:', err instanceof Error ? err.message : err)
      return null
    }
  })()
  data.authReady = authReady

  authReady.then((sessionId) => {
    if (!sessionId) {
      socket.emit('room:error', {
        code: 'AUTH_FAILED',
        message: 'Session ticket missing, invalid or expired — reload the page to get a new one.',
      })
      socket.disconnect(true)
      return
    }
    ctx.socketSession.set(socket.id, sessionId)
    socket.data.sessionId = sessionId
    console.log(`[engine] ${new Date().toISOString()} socket ${socket.id} authenticated`)
  })

  registerHandlers(socket)
})

// ── boot: WAL + crash recovery (runs on every hot reload) ────────────────────
async function boot(): Promise<void> {
  if (process.env.DATABASE_URL?.startsWith('file:')) {
    try {
      // $queryRaw (not execute) — PRAGMA returns a result row on SQLite.
      await db.$queryRawUnsafe('PRAGMA journal_mode=WAL;')
      console.log('[engine] SQLite WAL mode enabled')
    } catch (e) {
      console.error('[engine] WAL pragma failed (continuing):', e instanceof Error ? e.message : e)
    }
  }
  try {
    const liveRooms = await db.room.findMany({
      where: { status: { in: ['LIVE', 'PAUSED'] } },
      select: { id: true, code: true },
    })
    let recovered = 0
    for (const r of liveRooms) {
      try {
        const rt = await ensureRuntime(r.id)
        if (rt) recovered++
      } catch (e) {
        console.error(`[engine] recovery failed for room ${r.code}:`, e)
      }
    }
    console.log(`[engine] boot recovery: ${recovered}/${liveRooms.length} live/paused room(s) loaded`)
  } catch (e) {
    console.error('[engine] boot recovery query failed:', e)
  }
}
void boot()

// ── periodic sweeps ──────────────────────────────────────────────────────────
async function sweepRoomStatus(): Promise<void> {
  for (const rt of [...runtimes.values()]) {
    try {
      const room = await db.room.findUnique({ where: { id: rt.roomId }, select: { status: true } })
      if (!room) {
        unloadRuntime(rt)
        continue
      }
      if (room.status === 'CLOSED') {
        console.log(`[engine] sweep: room ${rt.code} was closed externally — unloading runtime`)
        io.to(roomName(rt.code)).emit('room:closed', { reason: 'This room was closed' })
        unloadRuntime(rt)
      } else if (room.status === 'COMPLETED' && rt.status !== 'COMPLETED') {
        // Room was completed externally (e.g. admin) while the runtime still
        // thinks it is live — stop the clocks, sync clients, unload.
        console.log(`[engine] sweep: room ${rt.code} was completed externally — unloading runtime`)
        rt.status = 'COMPLETED'
        rt.phase = 'COMPLETED'
        rt.deadlineAt = null
        unloadRuntime(rt)
        const { broadcastRoomState } = await import('./snapshot')
        await broadcastRoomState(rt.code)
      }
    } catch (e) {
      console.error(`[engine] status sweep error room ${rt.code}:`, e)
    }
  }
}

async function sweepTickets(): Promise<void> {
  try {
    const res = await db.socketTicket.deleteMany({ where: { expiresAt: { lt: new Date() } } })
    if (res.count > 0) console.log(`[engine] sweep: deleted ${res.count} expired socket ticket(s)`)
  } catch (e) {
    console.error('[engine] ticket sweep error:', e)
  }
}

const statusSweep = setInterval(() => void sweepRoomStatus(), 10_000)
const ticketSweep = setInterval(() => void sweepTickets(), 5 * 60_000)
statusSweep.unref?.()
ticketSweep.unref?.()

// ── register teardown for the next hot reload (server stays up) ──────────────
g.__puEngineTeardown = () => {
  clearInterval(statusSweep)
  clearInterval(ticketSweep)
  for (const rt of [...runtimes.values()]) unloadRuntime(rt)
  ctx.roomSockets.clear()
  ctx.socketSession.clear()
  ctx.io = null
  io.removeAllListeners('connection')
  io.sockets.sockets.forEach((s) => {
    s.disconnect(true)
  })
  console.log('[engine] hot reload: previous engine handlers torn down')
}

process.on('unhandledRejection', (reason) => {
  console.error('[engine] unhandled rejection:', reason)
})
process.on('uncaughtException', (err) => {
  console.error('[engine] uncaught exception:', err)
})

// reload-probe 1791877154
