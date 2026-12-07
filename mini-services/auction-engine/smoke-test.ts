/**
 * Dugout Arena engine smoke test — exercises the full auction lifecycle against
 * the LIVE engine on :3003 (direct localhost connection, path '/').
 *
 * Covers: ticket auth, hello (participant + public spectator), join_request,
 * team:select, host:start (pool freeze + first nomination turn), nomination,
 * bids (accepted / TOO_LOW / OWN_BID / spectator-rejected / idempotent
 * duplicate), soft close, lot:sold (SquadEntry + purse assertions),
 * host:skip_lot (force unsold), pause/resume, nomination auto-pick,
 * completion, chat, close_room, and cleanup.
 *
 * Run: bun mini-services/auction-engine/smoke-test.ts
 */
import { PrismaClient } from '@prisma/client'
import { createHash, randomBytes } from 'crypto'
import { io as ioc, type Socket } from 'socket.io-client'
import { nextBidAmount } from '../../shared/rules'

process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:/home/z/my-project/db/custom.db'

const db = new PrismaClient()
const ENGINE_URL = 'http://localhost:3003'
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let passed = 0
let failed = 0
function check(label: string, cond: boolean, detail?: unknown): void {
  if (cond) {
    passed++
    console.log(`  PASS ${label}`)
  } else {
    failed++
    console.log(`  FAIL ${label}${detail !== undefined ? ` — ${JSON.stringify(detail) ?? String(detail)}` : ''}`)
  }
}

// NOTE (r11 root-cause of the "first-connect stall" seen in rounds 8–10): the
// engine NEVER stalls — browser clients via the gateway were always instant,
// and server logs showed handshakes processed in ~30ms. Two Bun CLIENT quirks
// conspired instead: (1) the polling transport (node-XMLHttpRequest shim) holds
// the engine.io handshake response until the socket is force-closed, so
// websocket-only transport is mandatory here; (2) the 'connect' event can fire
// in the window between socket creation and waitConnect() attaching its
// listener (proven via engine-level tracing), so waitConnect() guards with
// s.connected. Both are client-side; production browsers are unaffected.
function connect(ticket: string): Socket {
  return ioc(ENGINE_URL, { path: '/', transports: ['websocket'], auth: { ticket }, reconnection: false })
}
function waitConnect(s: Socket): Promise<void> {
  // Bun quirk guard: the 'connect' event can fire in the window between socket
  // creation and this call (r11 — proven via engine-level tracing: all three
  // sockets fired 'connect' client-side yet a listener attached one statement
  // later never saw it). If the socket is already connected, resolve at once.
  if (s.connected) return Promise.resolve()
  return new Promise((resolve, reject) => {
    // 10s: generous for a local websocket handshake (observed ~10ms); only a
    // real engine failure should ever trip this.
    const t = setTimeout(() => reject(new Error('connect timeout')), 10000)
    s.once('connect', () => {
      clearTimeout(t)
      resolve()
    })
    s.once('connect_error', (e) => {
      clearTimeout(t)
      reject(new Error(`connect_error: ${e.message}`))
    })
  })
}
function ack<T = { ok: boolean; error?: { code: string; message: string }; accepted?: boolean; duplicate?: boolean }>(
  s: Socket,
  ev: string,
  payload: unknown,
  ms = 8000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`ack timeout: ${ev}`)), ms)
    s.timeout(ms).emit(ev, payload, (err: unknown, resp: T) => {
      clearTimeout(t)
      if (err) reject(new Error(`ack transport error: ${String(err)}`))
      else resolve(resp)
    })
  })
}
function once<T = Record<string, any>>(
  s: Socket,
  ev: string,
  pred: (d: T) => boolean = () => true,
  ms = 20000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      s.off(ev, h)
      reject(new Error(`timeout (${ms}ms) waiting for ${ev}`))
    }, ms)
    const h = (d: T) => {
      if (pred(d)) {
        clearTimeout(t)
        s.off(ev, h)
        resolve(d)
      }
    }
    s.on(ev, h)
  })
}

// ── state shared across the flow ─────────────────────────────────────────────
const ids: { roomId?: string; ruleId?: string; sessionIds: string[] } = { sessionIds: [] }

async function setup(): Promise<{ code: string; ticket1: string; ticket2: string; ticket3: string; hostPId: string; f0: { id: string }; f1: { id: string } }> {
  // Pre-clean leftovers from any earlier interrupted run.
  await db.room.deleteMany({ where: { code: { startsWith: 'SM' } } })
  await db.ruleProfile.deleteMany({ where: { name: 'PU Smoke Rules' } })
  const oldSessions = await db.session.findMany({ where: { guestName: { in: ['Smoke Host', 'Smoke Rival', 'Smoke Watcher'] } }, select: { id: true } })
  for (const s of oldSessions) await db.socketTicket.deleteMany({ where: { sessionId: s.id } })
  await db.session.deleteMany({ where: { guestName: { in: ['Smoke Host', 'Smoke Rival', 'Smoke Watcher'] } } })

  const mkSession = async (guestName: string) => {
    const token = randomBytes(32).toString('base64url')
    const s = await db.session.create({
      data: { tokenHash: sha256(token), guestName, expiresAt: new Date(Date.now() + 3600_000) },
    })
    ids.sessionIds.push(s.id)
    const ticket = randomBytes(32).toString('base64url')
    await db.socketTicket.create({
      data: { tokenHash: sha256(ticket), sessionId: s.id, expiresAt: new Date(Date.now() + 600_000) },
    })
    return { session: s, ticket }
  }

  const rule = await db.ruleProfile.create({
    data: {
      name: 'PU Smoke Rules',
      version: 1,
      format: 'MINI',
      purse: 2000,
      minSquad: 2,
      maxSquad: 4,
      maxOverseas: 4,
      bidTiersJson: JSON.stringify([{ upTo: 100, step: 10 }, { upTo: 1000, step: 25 }]),
      bidSeconds: 4,
      extensionSeconds: 4,
      nominationSeconds: 6,
      allowSpectators: true,
      spectatorChat: true,
      enforceMinSquadReserve: false,
      marqueeFirst: true,
    },
  })
  ids.ruleId = rule.id

  const franchises = await db.franchise.findMany({ orderBy: { order: 'asc' }, take: 2 })
  const f0 = { id: franchises[0].id }
  const f1 = { id: franchises[1].id }

  const code = 'SM' + randomBytes(2).toString('hex').toUpperCase()
  const room = await db.room.create({
    data: {
      code,
      name: 'Smoke Test Auction',
      isPublic: true,
      status: 'LOBBY',
      format: 'MINI',
      hostSessionId: 'pending',
      ruleProfileId: rule.id,
      franchiseIdsJson: JSON.stringify([f0.id, f1.id]),
      poolSize: 4,
    },
  })
  ids.roomId = room.id

  const s1 = await mkSession('Smoke Host')
  const s2 = await mkSession('Smoke Rival')
  const s3 = await mkSession('Smoke Watcher')

  await db.room.update({ where: { id: room.id }, data: { hostSessionId: s1.session.id } })
  const host = await db.participant.create({
    data: {
      roomId: room.id,
      sessionId: s1.session.id,
      displayName: 'Smoke Host',
      role: 'HOST',
      isActive: true,
    },
  })
  await db.room.update({ where: { id: room.id }, data: { hostParticipantId: host.id } })

  return { code, ticket1: s1.ticket, ticket2: s2.ticket, ticket3: s3.ticket, hostPId: host.id, f0, f1 }
}

async function cleanup(): Promise<void> {
  if (ids.roomId) await db.room.deleteMany({ where: { id: ids.roomId } })
  if (ids.ruleId) await db.ruleProfile.deleteMany({ where: { id: ids.ruleId } })
  for (const sid of ids.sessionIds) {
    await db.socketTicket.deleteMany({ where: { sessionId: sid } })
    await db.session.deleteMany({ where: { id: sid } })
  }
}

async function main(): Promise<void> {
  console.log('— PaddleUp engine smoke test —')

  // 0. engine alive + auth enforcement: a bogus ticket must be rejected.
  const badSock = ioc(ENGINE_URL, { path: '/', transports: ['websocket'], auth: { ticket: 'definitely-not-a-valid-ticket-123' }, reconnection: false })
  const authErr = await once(badSock, 'room:error', (e) => e.code === 'AUTH_FAILED', 8000)
  check('engine alive: invalid ticket → AUTH_FAILED', authErr.code === 'AUTH_FAILED', authErr)
  badSock.close()

  const { code, ticket1, ticket2, ticket3, hostPId, f0, f1 } = await setup()
  const c1 = connect(ticket1) // host
  const c2 = connect(ticket2) // rival player
  const c3 = connect(ticket3) // spectator
  try {
    await waitConnect(c1)
    await waitConnect(c2)
    await waitConnect(c3)
    check('all three sockets connected with valid tickets', true)

    // 1. host hello → participant snapshot
    const hostStateP = once(c1, 'room:state', (s: any) => s.room.code === code && s.myParticipantId === hostPId)
    const helloAck = await ack(c1, 'room:hello', { code })
    check('room:hello ack ok', helloAck.ok === true, helloAck)
    const hostState = await hostStateP
    check('hello snapshot: participant + LOBBY', hostState.room.status === 'LOBBY' && hostState.myParticipantId === hostPId, hostState.room)

    // bad-code hello
    const bad = await ack(c1, 'room:hello', { code: 'ZZZZZZ' })
    check('hello with unknown code → NOT_FOUND', bad.ok === false && bad.error?.code === 'NOT_FOUND', bad)

    // 2. rival join_request as player
    const rivalStateP = once(c2, 'room:state', (s: any) => s.room.code === code && !!s.myParticipantId)
    const partsP = once(c1, 'room:participants', (p: any) => p.participants.length === 2)
    const joinAck = await ack(c2, 'room:join_request', { code, as: 'player' })
    check('join_request (player) ack ok', joinAck.ok === true, joinAck)
    const rivalState = await rivalStateP
    const rivalPId = rivalState.myParticipantId as string
    check('rival got fresh snapshot with own participantId', !!rivalPId, rivalState.myParticipantId)
    const parts = await partsP
    check('participants broadcast shows 2 members', parts.participants.length === 2, parts)

    // 3. team selections
    const r2ClaimP = once(c1, 'room:participants', (p: any) => p.participants.some((x: any) => x.id === rivalPId && x.franchiseId === f1.id))
    const selAck2 = await ack(c2, 'team:select', { franchiseId: f1.id })
    check('rival team:select ack ok', selAck2.ok === true, selAck2)
    await r2ClaimP
    const hostClaimP = once(c2, 'room:participants', (p: any) => p.participants.some((x: any) => x.id === hostPId && x.franchiseId === f0.id))
    const selAck1 = await ack(c1, 'team:select', { franchiseId: f0.id })
    check('host team:select ack ok', selAck1.ok === true, selAck1)
    await hostClaimP

    // host cannot start with < 2 claimed? (both claimed now — start should work)
    const startStateP = once(c1, 'room:state', (s: any) => s.room.code === code && s.room.status === 'LIVE')
    const startAck = await ack(c1, 'host:start', {})
    check('host:start ack ok', startAck.ok === true, startAck)
    const startState = await startStateP
    check('room LIVE after start', startState.room.status === 'LIVE' && startState.runtime?.phase === 'NOMINATION', startState.runtime)
    check('pool frozen at poolSize 4', startState.poolPlayers.length === 4 && startState.remainingPlayerIds.length === 4, {
      pool: startState.poolPlayers?.length,
      remaining: startState.remainingPlayerIds?.length,
    })
    check('first nomination turn = first claimed franchise (host)', startState.runtime?.nominatorParticipantId === hostPId, startState.runtime?.nominatorParticipantId)
    const initialRemaining: string[] = startState.remainingPlayerIds
    const poolById = new Map<string, any>(startState.poolPlayers.map((p: any) => [p.id, p]))

    // non-host cannot start (already LIVE → ROOM_NOT_LOBBY, still proves the guard path)
    const notHost = await ack(c2, 'host:pause', {})
    check('non-host host:pause → NOT_HOST', notHost.ok === false && notHost.error?.code === 'NOT_HOST', notHost)

    // 4. spectator hello on public LIVE room
    const specStateP = once(c3, 'room:state', (s: any) => s.room.code === code && s.room.status === 'LIVE')
    const specHello = await ack(c3, 'room:hello', { code })
    check('spectator hello ack ok', specHello.ok === true, specHello)
    const specState = await specStateP
    check('spectator snapshot has myParticipantId null', specState.myParticipantId === null)

    // 5. host nominates the first remaining player
    const nominateP = once(c2, 'runtime:update', (r: any) => r.runtime.phase === 'BIDDING' && r.runtime.lot?.seq === 1)
    const playerX = initialRemaining[0]
    const baseX = poolById.get(playerX).basePrice as number
    const nomAck = await ack(c1, 'lot:nominate', { playerId: playerX })
    check('host lot:nominate ack ok', nomAck.ok === true, nomAck)
    const bidding = await nominateP
    check('runtime → BIDDING with base next bid', bidding.runtime.nextBidAmount === baseX && bidding.runtime.lot?.playerId === playerX, bidding.runtime)
    check('runtime:update carries remainingPlayerIds (nominated player removed)', Array.isArray(bidding.remainingPlayerIds) && bidding.remainingPlayerIds.length === 3 && !bidding.remainingPlayerIds.includes(playerX), bidding.remainingPlayerIds)
    const lot1Id = bidding.runtime.lot.id as string

    // spectator cannot bid
    const specBid = await ack(c3, 'bid:place', { lotId: lot1Id, amount: baseX, idempotencyKey: 'smoke-spec-bid-0001' })
    check('spectator bid → SPECTATOR', specBid.ok === false && specBid.error?.code === 'SPECTATOR', specBid)

    // 4b. the lurker becomes a joined spectator → live presence appears
    const presenceJoinP = once(c1, 'room:presence', (p: any) => (p.watching ?? []).length === 1 && p.watching[0].name === 'Smoke Watcher')
    const specSnapP = once(c3, 'room:state', (s: any) => s.room.code === code && (s.presence?.watching ?? []).length === 1)
    const specJoin = await ack(c3, 'room:join_request', { code, as: 'spectator' })
    check('spectator join_request (live room) ack ok', specJoin.ok === true, specJoin)
    const presenceJoin = await presenceJoinP
    check('room:presence broadcast when a spectator joins', presenceJoin.watching[0].name === 'Smoke Watcher' && !!presenceJoin.watching[0].id, presenceJoin)
    const specSnap = await specSnapP
    check('snapshot carries presence.watching (with participant id)', specSnap.presence.watching.length === 1 && specSnap.presence.watching[0].id === specSnap.myParticipantId, specSnap.presence)
    check('presence.online lists connected host + rival with franchises', Array.isArray(presenceJoin.online) && presenceJoin.online.length === 2 && presenceJoin.online.every((o: any) => (o.role === 'HOST' || o.role === 'PLAYER') && typeof o.franchiseId === 'string'), presenceJoin.online)

    // rival opens at base
    const bidNewP1 = once(c1, 'bid:new', (b: any) => b.amount === baseX)
    const b1 = await ack(c2, 'bid:place', { lotId: lot1Id, amount: baseX, idempotencyKey: 'smoke-bid-00000001' })
    check('rival opening bid accepted', b1.ok === true && b1.accepted === true, b1)
    const bn1 = await bidNewP1
    const tiersX = [{ upTo: 100, step: 10 }, { upTo: 1000, step: 25 }] as const
    const next1 = nextBidAmount(baseX, baseX, [...tiersX])
    check('bid:new broadcast with franchise + next bid', bn1.franchiseId === f1.id && bn1.nextBidAmount === next1, { next1, got: bn1.nextBidAmount })

    // host bids too low
    const tooLow = await ack(c1, 'bid:place', { lotId: lot1Id, amount: baseX, idempotencyKey: 'smoke-bid-00000002' })
    check('too-low bid → TOO_LOW', tooLow.ok === false && tooLow.error?.code === 'TOO_LOW', tooLow)

    // host bids the next valid amount
    await sleep(450)
    const bidNewP2 = once(c2, 'bid:new', (b: any) => b.amount === next1)
    const b2 = await ack(c1, 'bid:place', { lotId: lot1Id, amount: next1, idempotencyKey: 'smoke-bid-00000003' })
    check('host counter-bid accepted (next tier step)', b2.ok === true && b2.accepted === true, b2)
    await bidNewP2

    // host outbids themselves (valid amount, same franchise)
    await sleep(450)
    const ownAmount = nextBidAmount(baseX, next1, [...tiersX])
    const own = await ack(c1, 'bid:place', { lotId: lot1Id, amount: ownAmount, idempotencyKey: 'smoke-bid-00000004' })
    check('own-bid → OWN_BID', own.ok === false && own.error?.code === 'OWN_BID', own)

    // rival wins the lot (soft close should extend the clock)
    await sleep(800)
    const winning = nextBidAmount(baseX, next1, [...tiersX])
    const bidNewP3 = once(c1, 'bid:new', (b: any) => b.amount === winning)
    const b3 = await ack(c2, 'bid:place', { lotId: lot1Id, amount: winning, idempotencyKey: 'smoke-bid-00000005' })
    check('rival winning bid accepted', b3.ok === true && b3.accepted === true, b3)
    const bn3 = await bidNewP3
    check('soft close extended the deadline', bn3.deadlineAt > Date.now() + 2000, { deadlineIn: bn3.deadlineAt - Date.now() })

    // bid ladder: a mid-lot re-hello snapshot must carry the full escalation
    const ladderP = once(c1, 'room:state', (s: any) => s.room.code === code && (s.bids ?? []).length === 3)
    const rehello = await ack(c1, 'room:hello', { code })
    check('mid-lot re-hello ack ok', rehello.ok === true, rehello)
    const ladder = await ladderP
    check(
      'snapshot bids = escalation ladder for the live lot',
      ladder.bids[0].amount === baseX && ladder.bids[2].amount === winning && ladder.bids[2].franchiseId === f1.id && ladder.bids.every((b: any, i: number) => b.seq === i + 1),
      ladder.bids
    )

    // idempotent duplicate
    await sleep(500)
    const dup = await ack(c2, 'bid:place', { lotId: lot1Id, amount: winning + 99, idempotencyKey: 'smoke-bid-00000005' })
    check('duplicate idempotencyKey → duplicate ack', dup.ok === true && dup.accepted === true && dup.duplicate === true, dup)

    // wait for the hammer
    const sold = await once(c1, 'lot:sold', (s: any) => s.lot.seq === 1, 25000)
    check('lot:sold to rival franchise at winning price', sold.lot.status === 'SOLD' && sold.lot.soldToFranchiseId === f1.id && sold.lot.soldPrice === winning, sold.lot)
    const rivalTeam1 = (sold.teams as any[]).find((t) => t.franchiseId === f1.id)
    const hostTeam1 = (sold.teams as any[]).find((t) => t.franchiseId === f0.id)
    check('teams payload: rival purse debited', rivalTeam1.spent === winning && rivalTeam1.purseRemaining === 2000 - winning, rivalTeam1)
    check('teams payload: host purse untouched', hostTeam1.spent === 0 && hostTeam1.purseRemaining === 2000, hostTeam1)
    const entry = await db.squadEntry.findFirst({ where: { roomId: ids.roomId, playerId: playerX } })
    check('SquadEntry persisted with price', !!entry && entry.price === winning, entry)

    // 6. rotation → rival nominates next
    const nomP2 = once(c1, 'runtime:update', (r: any) => r.runtime.phase === 'NOMINATION' && r.runtime.nominatorParticipantId === rivalPId)
    const rot = await nomP2
    check('nomination rotated to rival', rot.runtime.nominatorParticipantId === rivalPId, rot.runtime)
    const remaining2 = initialRemaining.filter((id) => id !== playerX)
    const playerY = remaining2[0]
    const baseY = poolById.get(playerY).basePrice as number
    const bid2P = once(c1, 'runtime:update', (r: any) => r.runtime.phase === 'BIDDING' && r.runtime.lot?.seq === 2)
    const nomAck2 = await ack(c2, 'lot:nominate', { playerId: playerY })
    check('rival nomination ack ok', nomAck2.ok === true, nomAck2)
    const lot2 = await bid2P
    const lot2Id = lot2.runtime.lot.id as string

    // host bids, then host skips the lot → force UNSOLD despite a bid
    const hb = await ack(c1, 'bid:place', { lotId: lot2Id, amount: baseY, idempotencyKey: 'smoke-bid-00000006' })
    check('host bid on lot 2 accepted', hb.ok === true && hb.accepted === true, hb)
    const unsoldP = once(c1, 'lot:unsold', (u: any) => u.lot.seq === 2, 15000)
    const skipAck = await ack(c1, 'host:skip_lot', {})
    check('host:skip_lot ack ok', skipAck.ok === true, skipAck)
    const unsold = await unsoldP
    check('lot 2 force-settled UNSOLD despite a bid', unsold.lot.status === 'UNSOLD', unsold.lot)
    const noEntry = await db.squadEntry.findFirst({ where: { roomId: ids.roomId, playerId: playerY } })
    check('no SquadEntry for the skipped player', !noEntry)

    // 7. rotation → host's turn; pause + resume; then let auto-nominate fire
    const nomP3 = once(c1, 'runtime:update', (r: any) => r.runtime.phase === 'NOMINATION' && r.runtime.nominatorParticipantId === hostPId)
    await nomP3
    const pausedP = once(c2, 'runtime:update', (r: any) => r.runtime.roomStatus === 'PAUSED')
    const pauseAck = await ack(c1, 'host:pause', {})
    check('host:pause ack ok + runtime PAUSED', pauseAck.ok === true)
    const pausedAt = await pausedP
    check('pause broadcast roomStatus PAUSED', pausedAt.runtime.roomStatus === 'PAUSED')
    await sleep(1000)
    const resumedP = once(c2, 'runtime:update', (r: any) => r.runtime.roomStatus === 'LIVE')
    const resumeAck = await ack(c1, 'host:resume', {})
    check('host:resume ack ok + runtime LIVE', resumeAck.ok === true)
    const resumedAt = await resumedP
    check('resume broadcast roomStatus LIVE', resumedAt.runtime.roomStatus === 'LIVE')

    // auto-nominate fires without a nomination
    const autoBid = await once(c1, 'runtime:update', (r: any) => r.runtime.phase === 'BIDDING' && r.runtime.lot?.seq === 3, 20000)
    const playerAuto = autoBid.runtime.lot.playerId as string
    check('nomination timeout → engine auto-nominated lot 3', autoBid.runtime.lot.seq === 3, autoBid.runtime.lot)

    // nobody bids → unsold, and the player does NOT return to the pool
    const unsold3 = await once(c1, 'lot:unsold', (u: any) => u.lot.seq === 3, 20000)
    check('lot 3 unsold by timeout', unsold3.lot.status === 'UNSOLD', unsold3.lot)

    // 8. rotation → rival nominates the LAST remaining player and buys at base
    const nomP4 = once(c1, 'runtime:update', (r: any) => r.runtime.phase === 'NOMINATION' && r.runtime.nominatorParticipantId === rivalPId)
    await nomP4
    const remaining4 = initialRemaining.filter((id) => id !== playerX && id !== playerY && id !== playerAuto)
    check('exactly one player left in the pool', remaining4.length === 1, remaining4)
    const playerZ = remaining4[0]
    const baseZ = poolById.get(playerZ).basePrice as number
    const bid4P = once(c1, 'runtime:update', (r: any) => r.runtime.phase === 'BIDDING' && r.runtime.lot?.seq === 4)
    const nomAck4 = await ack(c2, 'lot:nominate', { playerId: playerZ })
    check('rival nominated the last player', nomAck4.ok === true, nomAck4)
    const lot4 = await bid4P
    const lot4Id = lot4.runtime.lot.id as string
    const fin = await ack(c2, 'bid:place', { lotId: lot4Id, amount: baseZ, idempotencyKey: 'smoke-bid-00000007' })
    check('rival final bid accepted', fin.ok === true && fin.accepted === true, fin)
    const sold4 = await once(c1, 'lot:sold', (s: any) => s.lot.seq === 4, 25000)
    check('lot 4 sold at base', sold4.lot.status === 'SOLD' && sold4.lot.soldPrice === baseZ, sold4.lot)

    // 9. pool empty → COMPLETED (full snapshot broadcast)
    const doneState = await once(c2, 'room:state', (s: any) => s.room.code === code && s.room.status === 'COMPLETED', 20000)
    check('room COMPLETED broadcast', doneState.room.status === 'COMPLETED' && doneState.runtime?.phase === 'COMPLETED', doneState.runtime)
    check('empty remaining pool in final snapshot', doneState.remainingPlayerIds.length === 0 && doneState.lots.length === 4, {
      remaining: doneState.remainingPlayerIds?.length,
      lots: doneState.lots?.length,
    })
    const dbRoom = await db.room.findUnique({ where: { id: ids.roomId } })
    check('DB room COMPLETED with completedAt', dbRoom?.status === 'COMPLETED' && !!dbRoom?.completedAt, dbRoom?.status)

    // 10. chat
    const chatP = once(c1, 'chat:new', (m: any) => m.text === 'Good auction!')
    const chatAck = await ack(c2, 'chat:send', { text: 'Good auction!' })
    check('chat:send ack ok', chatAck.ok === true, chatAck)
    const chatMsg = await chatP
    check('chat:new broadcast with author', chatMsg.participantId === rivalPId, chatMsg)

    // 10b. second tab of the same spectator: presence set must stay at 1
    const c3b = connect(ticket3)
    await waitConnect(c3b)
    const snapBP = once(c3b, 'room:state', (s: any) => s.room.code === code)
    const helloB = await ack(c3b, 'room:hello', { code })
    check('spectator second tab hello ok', helloB.ok === true, helloB)
    const snapB = await snapBP
    check('second tab snapshot still shows exactly 1 watcher (deduped)', (snapB.presence?.watching ?? []).length === 1, snapB.presence)
    let dupPresence = false
    const dupHandler = () => {
      dupPresence = true
    }
    c1.on('room:presence', dupHandler)
    await sleep(700)
    c1.off('room:presence', dupHandler)
    c3b.disconnect()
    check('extra tab churn does NOT re-broadcast presence', !dupPresence)

    // 10c. spectator fully disconnects → presence empties
    const presenceGoneP = once(c1, 'room:presence', (p: any) => (p.watching ?? []).length === 0)
    c3.disconnect()
    const presenceGone = await presenceGoneP
    check('room:presence empties when the last spectator leaves', presenceGone.watching.length === 0, presenceGone)

    // 11. close
    const closedP = once(c2, 'room:closed', (r: any) => r.reason === 'smoke complete')
    const closeAck = await ack(c1, 'host:close_room', { reason: 'smoke complete' })
    check('host:close_room ack ok', closeAck.ok === true, closeAck)
    const closed = await closedP
    check('room:closed broadcast with reason', closed.reason === 'smoke complete', closed)
    await sleep(700)
    const dbRoom2 = await db.room.findUnique({ where: { id: ids.roomId } })
    check('DB room CLOSED', dbRoom2?.status === 'CLOSED' && !!dbRoom2?.closedAt, dbRoom2?.status)

    // post-close events are rejected
    c2.connect()
    await waitConnect(c2)
    const postClose = await ack(c2, 'room:hello', { code })
    check('hello on closed room still shows snapshot', postClose.ok === true, postClose)
    const postJoin = await ack(c2, 'room:join_request', { code, as: 'spectator' })
    check('join on closed room → ROOM_CLOSED', postJoin.ok === false && postJoin.error?.code === 'ROOM_CLOSED', postJoin)
  } finally {
    c1.disconnect()
    c2.disconnect()
    c3.disconnect()
    await cleanup()
    console.log(`\n— smoke test done: ${passed} passed, ${failed} failed (test room cleaned up) —`)
  }
}

main()
  .catch((e) => {
    failed++
    console.error('SMOKE TEST CRASHED:', e)
  })
  .finally(async () => {
    await cleanup()
    await db.$disconnect()
    process.exit(failed > 0 ? 1 : 0)
  })
