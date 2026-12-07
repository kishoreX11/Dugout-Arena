import { PrismaClient } from '@prisma/client'
import { createHash, randomBytes } from 'crypto'
import { io as ioc, type Socket } from 'socket.io-client'

const db = new PrismaClient()
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
const ENGINE_URL = 'http://localhost:3003'
const t0 = Date.now()
const log = (...a: unknown[]) => console.log(`[+${Date.now() - t0}ms]`, ...a)

function once<T>(s: Socket, ev: string, pred: (d: T) => boolean = () => true, ms = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { s.off(ev, h); reject(new Error(`timeout waiting ${ev}`)) }, ms)
    const h = (d: T) => { if (pred(d)) { clearTimeout(t); s.off(ev, h); resolve(d) } }
    s.on(ev, h)
  })
}

async function main() {
  const badSock = ioc(ENGINE_URL, { path: '/', auth: { ticket: 'definitely-not-a-valid-ticket-123' }, reconnection: false })
  await once(badSock, 'room:error', (e: any) => e.code === 'AUTH_FAILED')
  log('bad socket done')
  badSock.close()

  // FULL smoke setup replica
  await db.room.deleteMany({ where: { code: { startsWith: 'SM' } } })
  await db.ruleProfile.deleteMany({ where: { name: 'PU Smoke Rules' } })
  const oldSessions = await db.session.findMany({ where: { guestName: { in: ['Smoke Host', 'Smoke Rival', 'Smoke Watcher'] } }, select: { id: true } })
  for (const s of oldSessions) await db.socketTicket.deleteMany({ where: { sessionId: s.id } })
  await db.session.deleteMany({ where: { guestName: { in: ['Smoke Host', 'Smoke Rival', 'Smoke Watcher'] } } })
  log('pre-clean done')

  const mkSession = async (guestName: string) => {
    const token = randomBytes(32).toString('base64url'
    )
    const s = await db.session.create({ data: { tokenHash: sha256(token), guestName, expiresAt: new Date(Date.now() + 3600_000) } })
    const ticket = randomBytes(32).toString('base64url'
    )
    await db.socketTicket.create({ data: { tokenHash: sha256(ticket), sessionId: s.id, expiresAt: new Date(Date.now() + 600_000) } })
    return { session: s, ticket }
  }
  const rule = await db.ruleProfile.create({ data: { name: 'PU Smoke Rules', version: 1, format: 'MINI', purse: 2000, minSquad: 2, maxSquad: 4, maxOverseas: 4, bidTiersJson: JSON.stringify([{ upTo: 100, step: 10 }, { upTo: 1000, step: 25 }]), bidSeconds: 4, extensionSeconds: 4, nominationSeconds: 6, allowSpectators: true, spectatorChat: true, enforceMinSquadReserve: false, marqueeFirst: true } })
  const franchises = await db.franchise.findMany({ orderBy: { order: 'asc' }, take: 2 })
  const code = 'SM' + randomBytes(2).toString('hex').toUpperCase()
  const room = await db.room.create({ data: { code, name: 'Smoke Test Auction', isPublic: true, status: 'LOBBY', format: 'MINI', hostSessionId: 'pending', ruleProfileId: rule.id, franchiseIdsJson: JSON.stringify([franchises[0].id, franchises[1].id]), poolSize: 4 } })
  const s1 = await mkSession('Smoke Host')
  const s2 = await mkSession('Smoke Rival')
  const s3 = await mkSession('Smoke Watcher')
  await db.room.update({ where: { id: room.id }, data: { hostSessionId: s1.session.id } })
  await db.participant.create({ data: { roomId: room.id, sessionId: s1.session.id, displayName: 'Smoke Host', role: 'HOST', isActive: true } })
  await db.room.update({ where: { id: room.id }, data: { hostParticipantId: (await db.participant.findFirst({ where: { roomId: room.id } }))!.id } })
  log('setup done, code =', code)

  const mk = (tk: string) => {
    const s = ioc(ENGINE_URL, { path: '/', auth: { ticket: tk }, reconnection: false })
    s.on('connect', () => log(`connected id=${s.id}`))
    s.on('connect_error', (e) => log(`connect_error: ${e.message}`))
    return s
  }
  const c1 = mk(s1.ticket)
  const c2 = mk(s2.ticket)
  const c3 = mk(s3.ticket)
  await new Promise((r) => setTimeout(r, 9000))
  log('done waiting — cleaning up')
  ;[c1, c2, c3].forEach((s) => s.disconnect())
  await db.room.deleteMany({ where: { id: room.id } })
  await db.ruleProfile.deleteMany({ where: { id: rule.id } })
  for (const s of [s1, s2, s3]) {
    await db.socketTicket.deleteMany({ where: { sessionId: s.session.id } })
    await db.session.deleteMany({ where: { id: s.session.id } })
  }
  process.exit(0)
}
main()
