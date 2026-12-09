/**
 * Dugout Arena engine — socket event handlers.
 *
 * Rules of engagement:
 *  - Identity comes ONLY from the validated ticket (socket.data.authReady);
 *    every privileged action re-checks participant + role server-side.
 *  - Every payload is validated with the shared zod schemas.
 *  - Every handler acks EXACTLY ONCE: handlers RETURN the ack payload and the
 *    `handle` wrapper delivers it (or a safe INTERNAL error on crash).
 *  - Money is integer lakh. No floats.
 */
import type { Participant, Room, RuleProfile } from '@prisma/client'
import { db } from './db'
import { toFranchiseDTO, toPlayerDTO, toPlayerSetDTO, toRuleProfileDTO } from './serialize'
import { getCachedAllPlayersWithSet, getCachedFranchises, getCachedPlayerSets } from './catalog-cache'
import { applyPresetRetentions, setFranchiseRetentions, finalizeRoomRetentions } from './retention'
import {
  EngineError,
  ctx,
  emitToRoom,
  roomName,
  type PuSocket,
  isParticipantReady,
  setParticipantReady,
  clearParticipantReady,
  clearRoomReady,
} from './context'
import { limiter } from './ratelimit'
import { codeToRoomId, enqueuePersist, runtimes, withRoomLock, runtimeDTO, clearTimer, type CachedParticipant, type RoomRuntime } from './state'
import {
  BID_GRACE_MS,
  advanceAfterFlash,
  armDeadline,
  armFlashFor,
  buildPoolIds,
  createLot,
  ensureRuntime,
  pickNominator,
  remainingPlayersOf,
  selectAndPresentNextPlayer,
  settleCurrentLot,
} from './runtime'
import { buildSnapshot, broadcastRoomState, participantsDTO } from './snapshot'
import { presenceFranchiseChanged, presenceJoined, presenceLeft } from './presence'
import { computeTeamStates } from './teams'
import {
  bidSchema,
  chatSchema,
  closeRoomSchema,
  joinRequestSchema,
  kickSchema,
  nominateSchema,
  teamSelectSchema,
  updateRulesSchema,
} from '../../shared/validation'
import { CHAT_LEN_MAX, RATE_LIMITS, ROOM_EVENTS } from '../../shared/constants'
import { isValidMode, buildModePoolIds, validateModeConfiguration } from '../../shared/modes'
import { checkBidLegality, formatPrice, minSquadReserve, nextBidAmount as computeNextBid } from '../../shared/rules'
import type { Ack, AuctionFormat, BidAck, ParticipantRole, PlayerDTO, RuleProfileDTO, TeamStateDTO } from '../../shared/types'

const helloSchema = joinRequestSchema.pick({ code: true })

// ── small helpers ────────────────────────────────────────────────────────────

function failAck(code: string, message: string): Ack {
  return { ok: false, error: { code, message } }
}

/** Run a handler and deliver its returned payload as the ack, exactly once. */
function handle<T extends Ack>(ack: unknown, fn: () => Promise<T>): void {
  fn().then(
    (r) => {
      if (typeof ack === 'function') (ack as (x: T) => void)(r)
    },
    (err) => {
      if (err instanceof EngineError) {
        if (typeof ack === 'function') (ack as (x: T) => void)(failAck(err.code, err.message) as T)
        return
      }
      console.error('[engine] handler error:', err)
      if (typeof ack === 'function') {
        ;(ack as (x: T) => void)(failAck('INTERNAL', 'Engine hiccup — try again in a moment') as T)
      }
    },
  )
}

function isUniqueViolation(e: unknown): boolean {
  return !!e && typeof e === 'object' && (e as { code?: string }).code === 'P2002'
}

function parseFranchiseIds(room: Room): string[] {
  try {
    const v = JSON.parse(room.franchiseIdsJson) as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function isHost(room: Room, p: Participant | null): boolean {
  if (!p) return false
  return p.id === room.hostParticipantId || p.sessionId === room.hostSessionId || p.role === 'HOST'
}

function requireRoomCode(socket: PuSocket): string {
  const code = socket.data.roomCode
  if (!code) throw new EngineError('NOT_IN_ROOM', 'Open a room first (room:hello)')
  return code
}

function joinRoom(socket: PuSocket, code: string): void {
  void socket.join(roomName(code))
  let set = ctx.roomSockets.get(code)
  if (!set) {
    set = new Set()
    ctx.roomSockets.set(code, set)
  }
  set.add(socket.id)
  socket.data.roomCode = code
}

function leaveRoom(socket: PuSocket, code: string): void {
  void socket.leave(roomName(code))
  const set = ctx.roomSockets.get(code)
  if (set) {
    set.delete(socket.id)
    if (set.size === 0) ctx.roomSockets.delete(code)
  }
  if (socket.data.roomCode === code) socket.data.roomCode = undefined
}

async function displayNameForSession(sessionId: string): Promise<{ displayName: string; userId: string | null }> {
  const s = await db.session.findUnique({
    where: { id: sessionId },
    include: { user: { select: { displayName: true } } },
  })
  if (!s) return { displayName: 'Guest', userId: null }
  return { displayName: s.user?.displayName ?? s.guestName ?? 'Guest', userId: s.userId }
}

/** Reactivate a returning participant; broadcast only when the flag flips. */
async function reactivateParticipant(room: Room, participant: Participant): Promise<void> {
  const rt = runtimes.get(room.id)
  if (rt) {
    rt.participantsBySession.set(participant.sessionId, {
      id: participant.id,
      role: participant.role,
      franchiseId: participant.franchiseId,
      isActive: true,
    })
  }
  if (!participant.isActive) {
    await db.participant.update({ where: { id: participant.id }, data: { isActive: true, lastSeenAt: new Date() } })
    emitToRoom(room.code, 'room:participants', { participants: await participantsDTO(room.id) })
  } else {
    void db.participant.update({ where: { id: participant.id }, data: { lastSeenAt: new Date() } }).catch(() => {})
  }
}

function bidErrorMessage(
  code: string,
  a: { amount: number; next: number; rule: RuleProfileDTO; team: TeamStateDTO; reserve: number; basePrice?: number },
): string {
  switch (code) {
    case 'BELOW_BASE_PRICE':
      return `Bid cannot be below player's base price of ${formatPrice(a.basePrice ?? a.next)}`
    case 'INVALID_INCREMENT':
      return 'Bid must follow the configured increment schedule'
    case 'INVALID_AMOUNT':
      return 'Invalid bid amount'
    case 'SQUAD_FULL':
      return `Squad is full (${a.team.squad.length}/${a.rule.maxSquad})`
    case 'OVERSEAS_CAP':
      return `Overseas cap reached (${a.team.overseasCount}/${a.rule.maxOverseas})`
    case 'OWN_BID':
      return 'Outbid yourself? You already hold the highest bid'
    case 'TOO_LOW':
      return `Bid too low — next valid bid is ${formatPrice(a.next)}`
    case 'RESERVE':
      return `Too thin — keep ${formatPrice(a.reserve)} in reserve to fill a minimum squad`
    case 'PURSE':
      return `Your purse can't cover ${formatPrice(a.amount)}`
    default:
      return 'That bid is not allowed right now'
  }
}

// ── registration ─────────────────────────────────────────────────────────────

export function registerHandlers(socket: PuSocket): void {
  /** Await ticket auth; throws a safe EngineError when it failed. */
  const auth = async (): Promise<string> => {
    const sid = (await socket.data.authReady) ?? null
    if (!sid) throw new EngineError('AUTH_FAILED', 'Your session ticket is invalid or expired — reload the page')
    return sid
  }

  // 1 ─ room:hello ────────────────────────────────────────────────────────────
  socket.on('room:hello', (p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const parsed = helloSchema.safeParse(p ?? {})
      if (!parsed.success) return failAck('INVALID_PAYLOAD', 'That room code does not look right')
      if (!limiter.check(`hello:${socket.id}`, 10, 10_000)) {
        return failAck('RATE_LIMITED', 'Slow down — too many room loads in a row')
      }
      const room = await db.room.findUnique({
        where: { code: parsed.data.code },
        include: { ruleProfile: true, participants: { where: { sessionId } } },
      })
      if (!room) return failAck('NOT_FOUND', 'No auction room with that code')
      if (room.status === 'CLOSED') return failAck('ROOM_CLOSED', 'This room has been closed by the host')
      codeToRoomId.set(room.code, room.id)
      const participant = room.participants[0] ?? null
      // NOTE: the room code IS the invitation — private rooms are simply not
      // listed in public discovery; anyone holding the code may view the room.
      joinRoom(socket, room.code)
      if (participant) {
        await reactivateParticipant(room, participant)
        presenceJoined(room.code, participant, socket.id)
      }
      if (room.status === 'LIVE' || room.status === 'PAUSED') await ensureRuntime(room.id)
      const snap = await buildSnapshot(room.id, sessionId, room)
      if (snap) socket.emit('room:state', snap)
      return { ok: true }
    }),
  )

  // 2 ─ room:join_request ─────────────────────────────────────────────────────
  socket.on('room:join_request', (p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const parsed = joinRequestSchema.safeParse(p ?? {})
      if (!parsed.success) return failAck('INVALID_PAYLOAD', 'Invalid join request')
      const { code, as } = parsed.data
      if (!limiter.check(`join:${socket.id}`, RATE_LIMITS.joinPerMinute, 60_000)) {
        return failAck('RATE_LIMITED', 'Too many join attempts — wait a moment')
      }
      const [room, who] = await Promise.all([
        db.room.findUnique({
          where: { code },
          include: { ruleProfile: true, participants: { orderBy: { joinedAt: 'asc' } } },
        }),
        displayNameForSession(sessionId),
      ])
      if (!room) return failAck('NOT_FOUND', 'No auction room with that code')
      codeToRoomId.set(room.code, room.id)
      const existingParticipants = room.participants
      const participant = existingParticipants.find((pt) => pt.sessionId === sessionId) ?? null
      // The code is the invite — private rooms are unlisted, not locked.
      if (room.status === 'CLOSED') return failAck('ROOM_CLOSED', 'This room has been closed by the host')

      const wasInThisRoom = socket.data.roomCode === room.code

      // Already a participant → idempotent re-join (reactivate + instant sync).
      if (participant) {
        joinRoom(socket, room.code)
        await reactivateParticipant(room, participant)
        presenceJoined(room.code, participant, socket.id)
        if (room.status === 'LIVE' || room.status === 'PAUSED') await ensureRuntime(room.id)
        if (wasInThisRoom) {
          socket.emit('room:joined', {
            myParticipantId: participant.id,
            myFranchiseId: participant.franchiseId,
            participants: existingParticipants.map((pt) => ({
              id: pt.id,
              displayName: pt.displayName,
              role: pt.role as ParticipantRole,
              franchiseId: pt.franchiseId,
              isActive: true,
              isReady: isParticipantReady(room.id, pt.id),
            })),
          })
        } else {
          const snap = await buildSnapshot(room.id, sessionId, room)
          if (snap) socket.emit('room:state', snap)
        }
        return { ok: true }
      }

      if (as === 'player') {
        if (room.status !== 'LOBBY') {
          const msg =
            room.status === 'COMPLETED'
              ? 'This auction has already finished'
              : 'The auction is already underway — join as a spectator instead'
          return failAck('ROOM_NOT_LOBBY', msg)
        }
        const roomFids = parseFranchiseIds(room)
        const playerParticipantCount = existingParticipants.filter((pt) => pt.role === 'HOST' || pt.role === 'PLAYER').length
        if (playerParticipantCount >= roomFids.length) {
          return failAck('ROOM_FULL', 'All player seats in this room are filled — you can join as a spectator')
        }
        const claimedSet = new Set(existingParticipants.map((c) => c.franchiseId).filter((fid): fid is string => !!fid))
        if (roomFids.every((f) => claimedSet.has(f))) {
          return failAck('ROOM_FULL', 'Every franchise in this room already has an owner')
        }
      } else {
        if (!['LOBBY', 'LIVE', 'PAUSED'].includes(room.status)) {
          return failAck('ROOM_ENDED', 'This auction has already finished')
        }
        if (!room.ruleProfile.allowSpectators) {
          return failAck('SPECTATORS_DISABLED', 'The host has switched spectators off for this room')
        }
      }

      let created: Participant
      try {
        created = await db.participant.create({
          data: {
            roomId: room.id,
            sessionId,
            userId: who.userId,
            displayName: who.displayName,
            role: as === 'player' ? 'PLAYER' : 'SPECTATOR',
            isActive: true,
          },
        })
      } catch (e) {
        if (isUniqueViolation(e)) {
          const existing = await db.participant.findUnique({
            where: { roomId_sessionId: { roomId: room.id, sessionId } },
          })
          if (existing) {
            joinRoom(socket, room.code)
            await reactivateParticipant(room, existing)
            presenceJoined(room.code, existing, socket.id)
            if (room.status === 'LIVE' || room.status === 'PAUSED') await ensureRuntime(room.id)
            if (wasInThisRoom) {
              socket.emit('room:joined', {
                myParticipantId: existing.id,
                myFranchiseId: existing.franchiseId,
                participants: await participantsDTO(room.id),
              })
            } else {
              const snap = await buildSnapshot(room.id, sessionId, room)
              if (snap) socket.emit('room:state', snap)
            }
            return { ok: true }
          }
        }
        throw e
      }

      const rt = runtimes.get(room.id)
      if (rt) {
        rt.participantsBySession.set(sessionId, {
          id: created.id,
          role: created.role,
          franchiseId: created.franchiseId,
          isActive: true,
        })
      }
      void db.roomEvent
        .create({
          data: {
            roomId: room.id,
            type: ROOM_EVENTS.PARTICIPANT_JOINED,
            payloadJson: JSON.stringify({ participantId: created.id, role: created.role, name: created.displayName }),
          },
        })
        .catch(() => {})

      joinRoom(socket, room.code)
      presenceJoined(room.code, created, socket.id)
      if (room.status === 'LIVE' || room.status === 'PAUSED') await ensureRuntime(room.id)

      const nextParticipants = [...existingParticipants, created].map((pt) => ({
        id: pt.id,
        displayName: pt.displayName,
        role: pt.role as ParticipantRole,
        franchiseId: pt.franchiseId,
        isActive: pt.isActive,
        isReady: isParticipantReady(room.id, pt.id),
      }))
      emitToRoom(room.code, 'room:participants', { participants: nextParticipants })
      if (wasInThisRoom) {
        // Client already holds the full room:state snapshot from room:hello; patch identity immediately.
        socket.emit('room:joined', {
          myParticipantId: created.id,
          myFranchiseId: created.franchiseId,
          participants: nextParticipants,
        })
      } else {
        const snap = await buildSnapshot(room.id, sessionId, room)
        if (snap) socket.emit('room:state', snap)
      }
      console.log(`[engine] ${created.displayName} joined room ${room.code} as ${created.role}`)
      return { ok: true }
    }),
  )

  // 2.5 ─ participant:toggle_ready ──────────────────────────────────────────
  socket.on('participant:toggle_ready', (_p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      if (room.status === 'CLOSED') return failAck('ROOM_CLOSED', 'This room has been closed')
      if (room.status !== 'LOBBY') return failAck('ROOM_NOT_LOBBY', 'Ready status can only be changed in the lobby')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!participant) return failAck('NOT_PARTICIPANT', 'You have not joined this room yet')
      if (!participant.isActive) return failAck('INACTIVE', 'You are no longer active in this room')
      if (!participant.franchiseId) {
        return failAck('NO_FRANCHISE', 'Claim a franchise first before indicating ready')
      }
      const current = isParticipantReady(room.id, participant.id)
      const next = !current
      setParticipantReady(room.id, participant.id, next)
      await db.roomEvent.create({
        data: {
          roomId: room.id,
          type: ROOM_EVENTS.PARTICIPANT_READY_CHANGED,
          payloadJson: JSON.stringify({
            participantId: participant.id,
            displayName: participant.displayName,
            isReady: next,
          }),
        },
      })
      emitToRoom(room.code, 'room:participants', { participants: await participantsDTO(room.id) })
      return { ok: true }
    }),
  )

  // 3 ─ team:select ───────────────────────────────────────────────────────────
  socket.on('team:select', (p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const parsed = teamSelectSchema.safeParse(p ?? {})
      if (!parsed.success) return failAck('INVALID_PAYLOAD', 'Invalid franchise selection')
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code }, include: { ruleProfile: true } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      if (room.status === 'CLOSED') return failAck('ROOM_CLOSED', 'This room has been closed')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!participant) return failAck('NOT_PARTICIPANT', 'You have not joined this room yet')
      if (participant.role === 'SPECTATOR') {
        return failAck('SPECTATOR', 'Spectators cannot run a franchise — rejoin as a player')
      }
      if (!participant.isActive) return failAck('INACTIVE', 'You are no longer active in this room')
      if (room.status !== 'LOBBY') return failAck('ROOM_NOT_LOBBY', 'Franchises are locked once the auction is live')
      const fids = parseFranchiseIds(room)
      if (!fids.includes(parsed.data.franchiseId)) {
        return failAck('INVALID_FRANCHISE', 'That franchise is not part of this room')
      }
      try {
        await db.participant.update({ where: { id: participant.id }, data: { franchiseId: parsed.data.franchiseId } })
      } catch (e) {
        if (isUniqueViolation(e)) return failAck('TEAM_TAKEN', 'That franchise is already taken — pick another one')
        throw e
      }
      clearParticipantReady(room.id, participant.id)
      await db.roomEvent.create({
        data: {
          roomId: room.id,
          type: ROOM_EVENTS.TEAM_SELECTED,
          payloadJson: JSON.stringify({
            participantId: participant.id,
            franchiseId: parsed.data.franchiseId,
            previousFranchiseId: participant.franchiseId,
          }),
        },
      })
      emitToRoom(room.code, 'room:participants', { participants: await participantsDTO(room.id) })
      // Move the live dot with the crest (claim / switch / release).
      presenceFranchiseChanged(room.code, participant.id, parsed.data.franchiseId)
      return { ok: true }
    }),
  )

  // 4 ─ team:release ──────────────────────────────────────────────────────────
  socket.on('team:release', (_p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      if (room.status === 'CLOSED') return failAck('ROOM_CLOSED', 'This room has been closed')
      if (room.status !== 'LOBBY') return failAck('ROOM_NOT_LOBBY', 'Franchises are locked once the auction is live')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!participant) return failAck('NOT_PARTICIPANT', 'You have not joined this room yet')
      if (!participant.franchiseId) return { ok: true } // idempotent
      clearParticipantReady(room.id, participant.id)
      await db.participant.update({ where: { id: participant.id }, data: { franchiseId: null } })
      await db.roomEvent.create({
        data: {
          roomId: room.id,
          type: ROOM_EVENTS.TEAM_RELEASED,
          payloadJson: JSON.stringify({ participantId: participant.id, franchiseId: participant.franchiseId }),
        },
      })
      emitToRoom(room.code, 'room:participants', { participants: await participantsDTO(room.id) })
      return { ok: true }
    }),
  )

  // 5 ─ host:start ────────────────────────────────────────────────────────────
  socket.on('host:start', (_p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code }, include: { ruleProfile: true } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!isHost(room, participant)) return failAck('NOT_HOST', 'Only the host can start the auction')
      if (room.status === 'CLOSED') return failAck('ROOM_CLOSED', 'This room has been closed')
      if (room.status !== 'LOBBY') return failAck('ROOM_NOT_LOBBY', 'The auction has already started')
      if (!isValidMode(room.format)) return failAck('INVALID_MODE', 'Unsupported auction mode')

      const fids = parseFranchiseIds(room)
      const [participants, retentions, allPlayers, franchises, playerSets] = await Promise.all([
        db.participant.findMany({ where: { roomId: room.id } }),
        db.roomRetention.findMany({ where: { roomId: room.id } }),
        getCachedAllPlayersWithSet(),
        getCachedFranchises(fids),
        getCachedPlayerSets(),
      ])
      const claimedFids = new Set(
        participants.filter((pp) => pp.franchiseId && fids.includes(pp.franchiseId)).map((pp) => pp.franchiseId as string),
      )
      if (claimedFids.size < 2) {
        return failAck('NEED_TWO_TEAMS', 'At least two franchises must be claimed before the gavel drops')
      }

      const retainedPlayerIds = new Set(retentions.map((r) => r.playerId))
      const poolIds = buildModePoolIds(
        room.format as AuctionFormat,
        allPlayers,
        room.poolSize,
        retainedPlayerIds
      )

      const playerById = new Map(allPlayers.map((row) => [row.id, toPlayerDTO(row)]))
      const poolPlayers = new Map<string, PlayerDTO>()
      for (const id of poolIds) {
        const dto = playerById.get(id)
        if (dto) poolPlayers.set(id, dto)
      }
      const remaining = new Set(poolIds)

      // 4. Find the first active set that contains pool players
      const firstSet = playerSets.find((s) => poolIds.some((id) => poolPlayers.get(id)?.playerSetId === s.id))
      const activeSetId = firstSet?.id ?? null

      const now = Date.now()
      try {
        if (retentions.length > 0) {
          await db.squadEntry.createMany({
            data: retentions.map((ret) => ({
              roomId: room.id,
              franchiseId: ret.franchiseId,
              playerId: ret.playerId,
              lotId: null,
              price: ret.price,
              acquisitionType: 'RETAINED',
            })),
            skipDuplicates: true,
          })
        }
        const [res] = await db.$transaction([
          db.room.updateMany({
            where: { id: room.id, status: 'LOBBY' },
            data: {
              status: 'LIVE',
              startedAt: new Date(now),
              phase: 'PLAYER_SELECTION',
              poolJson: JSON.stringify(poolIds),
              nominationTurnFranchiseId: null,
              activeSetId,
              completedSetIdsJson: JSON.stringify([]),
              currentDeadline: null,
              currentLotId: null,
            },
          }),
          db.roomEvent.create({
            data: {
              roomId: room.id,
              type: ROOM_EVENTS.AUCTION_STARTED,
              payloadJson: JSON.stringify({
                poolSize: poolIds.length,
                initialSetId: activeSetId,
                initialSetName: firstSet?.name,
              }),
            },
          }),
        ])
        if (res.count === 0) return failAck('ROOM_NOT_LOBBY', 'The auction has already started')
      } catch (e) {
        if (e instanceof EngineError) return failAck(e.code, e.message)
        throw e
      }

      // Build the in-memory runtime.
      const rt: RoomRuntime = {
        roomId: room.id,
        code: room.code,
        status: 'LIVE',
        phase: 'PLAYER_SELECTION',
        lot: null,
        lotPlayer: null,
        basePrice: 0,
        currentBid: null,
        nextBidAmount: null,
        deadlineAt: null,
        nominatorParticipantId: null,
        nominationTurnFranchiseId: null,
        flashUntil: null,
        lastSoldToFranchiseId: null,
        lastSoldPrice: null,
        remaining,
        poolPlayers,
        rule: toRuleProfileDTO(room.ruleProfile),
        franchises,
        timer: null,
        pausedRemainingMs: null,
        lock: Promise.resolve(),
        lotBids: [],
        activeSetId,
        activeSet: firstSet ?? null,
        playerSets,
        completedSetIds: new Set<string>(),
        participantsBySession: new Map<string, CachedParticipant>(
          participants.map((pp) => [pp.sessionId, { id: pp.id, role: pp.role, franchiseId: pp.franchiseId, isActive: pp.isActive }]),
        ),
        teamStates: null,
        seenBidKeys: new Set<string>(),
        persistQueue: Promise.resolve(),
      }
      runtimes.set(room.id, rt)
      codeToRoomId.set(room.code, room.id)
      clearRoomReady(room.id)

      // Immediately select and present Lot 1 (Phase 09: Automatic Sequential Random Selection)
      // selectAndPresentNextPlayer -> createLot already broadcasts the updated room state.
      await withRoomLock(rt, async () => {
        await selectAndPresentNextPlayer(rt)
      })

      console.log(`[engine] room ${room.code} LIVE — pool of ${poolIds.length} players, active set: ${firstSet?.name ?? 'Set 1'}`)
      return { ok: true }
    }),
  )

  // 6 ─ lot:nominate (DISABLED in Phase 09 — automatic random selection replaces manual nomination)
  socket.on('lot:nominate', (_p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      return failAck('NOMINATION_DISABLED', 'Manual player nomination has been removed. All players are selected automatically by the auction engine.')
    }),
  )

  // 7 ─ bid:place (the critical path) ─────────────────────────────────────────
  socket.on('bid:place', (p, ack) =>
    handle(ack, async (): Promise<BidAck> => {
      const sessionId = socket.data.sessionId ?? (await auth())
      const parsed = bidSchema.safeParse(p ?? {})
      if (!parsed.success) return failAck('INVALID_PAYLOAD', 'That bid did not parse — check the amount') as BidAck
      const { lotId, amount, idempotencyKey } = parsed.data
      if (!limiter.check(`bid:${socket.id}`, RATE_LIMITS.bidPerSecond, RATE_LIMITS.bidWindowMs)) {
        return failAck('RATE_LIMITED', 'Easy — that is too many bids too quickly') as BidAck
      }
      const code = requireRoomCode(socket)
      let roomId = codeToRoomId.get(code)
      let rt = roomId ? runtimes.get(roomId) : undefined
      if (!rt) {
        const room = await db.room.findUnique({ where: { code }, select: { id: true, status: true } })
        if (!room) return failAck('NOT_FOUND', 'That room no longer exists') as BidAck
        if (room.status === 'CLOSED') return failAck('ROOM_CLOSED', 'This room has been closed') as BidAck
        roomId = room.id
        codeToRoomId.set(code, room.id)
        rt = runtimes.get(room.id)
      }
      if (!rt || rt.status !== 'LIVE' || rt.phase !== 'BIDDING') {
        return failAck('NOT_BIDDING', 'Bidding is closed right now') as BidAck
      }
      if (rt.lot?.id !== lotId) return failAck('WRONG_LOT', 'That lot is no longer under the hammer') as BidAck

      return withRoomLock(rt, async (): Promise<BidAck> => {
        // Re-validate under the lock — state may have moved while we queued.
        if (rt.status !== 'LIVE' || rt.phase !== 'BIDDING' || !rt.lot) {
          throw new EngineError('NOT_BIDDING', 'Bidding is closed right now')
        }
        if (rt.lot.id !== lotId) throw new EngineError('WRONG_LOT', 'That lot is no longer under the hammer')
        if (rt.deadlineAt == null || Date.now() > rt.deadlineAt + BID_GRACE_MS) {
          throw new EngineError('LOT_CLOSED', 'The hammer has fallen on this lot')
        }

        // Fast in-memory participant lookup (falls back to DB only on cache miss).
        let participant: CachedParticipant | undefined = rt.participantsBySession.get(sessionId)
        if (!participant) {
          const row = await db.participant.findUnique({
            where: { roomId_sessionId: { roomId: rt.roomId, sessionId } },
            select: { id: true, role: true, franchiseId: true, isActive: true },
          })
          if (row) {
            participant = row
            rt.participantsBySession.set(sessionId, row)
          }
        }
        if (!participant || participant.role === 'SPECTATOR') {
          throw new EngineError('SPECTATOR', 'Spectators cannot bid — claim a franchise in the lobby')
        }
        if (!participant.isActive) throw new EngineError('INACTIVE', 'You are no longer active in this room')
        if (!participant.franchiseId) {
          throw new EngineError('NO_TEAM', 'You do not have a franchise yet — claim a team first')
        }

        // In-memory idempotency check (microseconds) before any DB access.
        if (rt.seenBidKeys.has(idempotencyKey)) {
          return { ok: true, accepted: true, duplicate: true }
        }

        if (rt.currentBid && rt.currentBid.franchiseId === participant.franchiseId) {
          throw new EngineError('OWN_BID', 'Outbid yourself? You already hold the highest bid')
        }
        const minNext = rt.nextBidAmount ?? rt.basePrice
        if (amount < minNext) {
          throw new EngineError('TOO_LOW', `Bid too low — next valid bid is ${formatPrice(minNext)}`)
        }

        // Full legality against cached authoritative team state (populated once per lot/sale).
        const remainingPlayers: PlayerDTO[] = remainingPlayersOf(rt)
        const teams =
          rt.teamStates ??
          (rt.teamStates = await computeTeamStates({
            roomId: rt.roomId,
            franchises: rt.franchises,
            rule: rt.rule,
            poolPlayers: rt.poolPlayers,
            remainingPlayers,
            started: true,
          }))
        const team = teams.find((t) => t.franchiseId === participant.franchiseId)
        if (!team) throw new EngineError('NO_TEAM', 'Your franchise is not part of this auction')
        const player = rt.lotPlayer
        if (!player) throw new EngineError('INTERNAL', 'Lot player missing')
        const cheapestRemaining = remainingPlayers.length > 0 ? Math.min(...remainingPlayers.map((pl) => pl.basePrice)) : 0
        const rejection = checkBidLegality({
          rule: rt.rule,
          team,
          basePrice: rt.basePrice,
          currentBidAmount: rt.currentBid?.amount ?? null,
          currentHighFranchiseId: rt.currentBid?.franchiseId ?? null,
          playerIsOverseas: player.isOverseas,
          amount,
          cheapestRemainingBasePrice: cheapestRemaining,
        })
        if (rejection) {
          const reserve = minSquadReserve(rt.rule, team.squad.length, cheapestRemaining)
          throw new EngineError(rejection, bidErrorMessage(rejection, { amount, next: minNext, rule: rt.rule, team, reserve, basePrice: rt.basePrice }))
        }

        // Restart the clock on every accepted bid using the room's configured bid timer
        // from settings (never dropping to a short 5-6s soft-close window).
        const now = Date.now()
        const resetSeconds = Math.max(rt.rule.bidSeconds, rt.rule.extensionSeconds)
        const deadlineAt = now + resetSeconds * 1000

        rt.seenBidKeys.add(idempotencyKey)
        rt.currentBid = { amount, franchiseId: participant.franchiseId, participantId: participant.id }
        rt.nextBidAmount = computeNextBid(rt.basePrice, amount, rt.rule.bidTiers)
        rt.deadlineAt = deadlineAt
        rt.lotBids.push({
          lotId,
          seq: rt.lotBids.length + 1,
          amount,
          franchiseId: participant.franchiseId,
          participantId: participant.id,
        })
        armDeadline(rt)
        emitToRoom(rt.code, 'bid:new', {
          lotId,
          amount,
          franchiseId: participant.franchiseId,
          participantId: participant.id,
          deadlineAt,
          nextBidAmount: rt.nextBidAmount,
        })

        // Persist bid + deadline + event in order in the background so the socket ack
        // and room broadcast return in microseconds without waiting for remote DB RTT.
        const persistFranchiseId = participant.franchiseId
        const persistParticipantId = participant.id
        enqueuePersist(rt, `bid:${amount}`, async () => {
          try {
            await db.$transaction([
              db.bid.create({
                data: {
                  lotId,
                  participantId: persistParticipantId,
                  franchiseId: persistFranchiseId,
                  amount,
                  idempotencyKey,
                },
              }),
              db.room.update({ where: { id: rt.roomId }, data: { currentDeadline: new Date(deadlineAt) } }),
              db.roomEvent.create({
                data: {
                  roomId: rt.roomId,
                  type: ROOM_EVENTS.BID_PLACED,
                  payloadJson: JSON.stringify({
                    lotId,
                    amount,
                    franchiseId: persistFranchiseId,
                    participantId: persistParticipantId,
                  }),
                },
              }),
            ])
          } catch (e) {
            if (!isUniqueViolation(e)) throw e
          }
        })

        return { ok: true, accepted: true }
      })
    }),
  )

  // 8 ─ host:pause ────────────────────────────────────────────────────────────
  socket.on('host:pause', (_p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!isHost(room, participant)) return failAck('NOT_HOST', 'Only the host can pause the auction')
      const rt = runtimes.get(room.id)
      if (!rt) return failAck('NOT_LIVE', 'The auction is not running')
      if (rt.status === 'PAUSED') return { ok: true } // idempotent
      if (rt.status !== 'LIVE') return failAck('NOT_LIVE', 'The auction is not running')
      await withRoomLock(rt, async () => {
        if (rt.status !== 'LIVE') return
        await rt.persistQueue
        if (rt.phase === 'BIDDING' || rt.phase === 'NOMINATION') {
          rt.pausedRemainingMs = rt.deadlineAt != null ? Math.max(0, rt.deadlineAt - Date.now()) : null
        }
        clearTimer(rt)
        rt.status = 'PAUSED'
        await db.$transaction([
          db.room.update({ where: { id: rt.roomId }, data: { status: 'PAUSED' } }),
          db.roomEvent.create({ data: { roomId: rt.roomId, type: ROOM_EVENTS.AUCTION_PAUSED, payloadJson: '{}' } }),
        ])
        emitToRoom(rt.code, 'runtime:update', { runtime: runtimeDTO(rt), serverTime: Date.now(), remainingPlayerIds: [...rt.remaining] })
      })
      console.log(`[engine] room ${rt.code} paused`)
      return { ok: true }
    }),
  )

  // 9 ─ host:resume ───────────────────────────────────────────────────────────
  socket.on('host:resume', (_p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!isHost(room, participant)) return failAck('NOT_HOST', 'Only the host can resume the auction')
      const rt = runtimes.get(room.id)
      if (!rt) return failAck('NOT_LIVE', 'The auction is not running')
      if (rt.status !== 'PAUSED') return failAck('NOT_PAUSED', 'The auction is not paused')
      await withRoomLock(rt, async () => {
        if (rt.status !== 'PAUSED') return
        rt.status = 'LIVE'
        const now = Date.now()
        const data: { status: string; currentDeadline?: Date } = { status: 'LIVE' }
        if (rt.phase === 'BIDDING' || rt.phase === 'NOMINATION') {
          const remaining = rt.pausedRemainingMs != null && rt.pausedRemainingMs > 0 ? rt.pausedRemainingMs : 5000
          rt.deadlineAt = now + remaining
          rt.pausedRemainingMs = null
          data.currentDeadline = new Date(rt.deadlineAt)
          armDeadline(rt)
        } else if (rt.phase === 'SOLD_FLASH' || rt.phase === 'UNSOLD_FLASH') {
          if (rt.flashUntil != null && rt.flashUntil > now) armFlashFor(rt, rt.flashUntil - now)
          else await advanceAfterFlash(rt)
        }
        await db.$transaction([
          db.room.update({ where: { id: rt.roomId }, data }),
          db.roomEvent.create({ data: { roomId: rt.roomId, type: ROOM_EVENTS.AUCTION_RESUMED, payloadJson: '{}' } }),
        ])
        emitToRoom(rt.code, 'runtime:update', { runtime: runtimeDTO(rt), serverTime: Date.now(), remainingPlayerIds: [...rt.remaining] })
      })
      console.log(`[engine] room ${rt.code} resumed`)
      return { ok: true }
    }),
  )

  // 10 ─ host:skip_lot ────────────────────────────────────────────────────────
  socket.on('host:skip_lot', (_p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!isHost(room, participant)) return failAck('NOT_HOST', 'Only the host can skip a lot')
      const rt = runtimes.get(room.id)
      if (!rt || rt.status !== 'LIVE' || rt.phase !== 'BIDDING') {
        return failAck('NOT_BIDDING', 'No lot is under the hammer right now')
      }
      await withRoomLock(rt, async () => {
        await settleCurrentLot(rt, 'forceUnsold')
      })
      console.log(`[engine] room ${rt.code}: host skipped lot`)
      return { ok: true }
    }),
  )

  // 11 ─ host:kick ────────────────────────────────────────────────────────────
  socket.on('host:kick', (p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const parsed = kickSchema.safeParse(p ?? {})
      if (!parsed.success) return failAck('INVALID_PAYLOAD', 'Invalid kick request')
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!isHost(room, participant)) return failAck('NOT_HOST', 'Only the host can remove participants')
      if (participant && parsed.data.participantId === participant.id) {
        return failAck('CANNOT_KICK_SELF', 'You cannot kick yourself — close the room instead')
      }
      const target = await db.participant.findFirst({ where: { id: parsed.data.participantId, roomId: room.id } })
      if (!target) return failAck('NOT_FOUND', 'No such participant in this room')
      const inLobby = room.status === 'LOBBY'
      clearParticipantReady(room.id, target.id)
      await db.$transaction([
        db.participant.update({
          where: { id: target.id },
          data: { isActive: false, ...(inLobby ? { franchiseId: null } : {}) },
        }),
        db.roomEvent.create({
          data: {
            roomId: room.id,
            type: ROOM_EVENTS.PARTICIPANT_KICKED,
            payloadJson: JSON.stringify({
              participantId: target.id,
              displayName: target.displayName,
              franchiseId: target.franchiseId,
              releasedFranchise: inLobby,
            }),
          },
        }),
      ])
      // Drop the target's sockets from this room.
      const io = ctx.io
      if (io) {
        for (const sid of [...(ctx.roomSockets.get(room.code) ?? [])]) {
          if (ctx.socketSession.get(sid) === target.sessionId) io.sockets.sockets.get(sid)?.disconnect(true)
        }
      }
      emitToRoom(room.code, 'room:participants', { participants: await participantsDTO(room.id) })
      console.log(`[engine] host removed ${target.displayName} from room ${room.code}`)
      return { ok: true }
    }),
  )

  // 11.5 ─ host:update_rules ──────────────────────────────────────────────────
  socket.on('host:update_rules', (p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const parsed = updateRulesSchema.safeParse(p ?? {})
      if (!parsed.success) return failAck('INVALID_PAYLOAD', parsed.error.issues[0]?.message ?? 'Invalid rules payload')
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code }, include: { ruleProfile: true } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      if (room.status === 'CLOSED') return failAck('ROOM_CLOSED', 'This room has been closed')
      if (room.status !== 'LOBBY') return failAck('ROOM_NOT_LOBBY', 'Room settings cannot be changed once the auction is live')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!isHost(room, participant)) return failAck('NOT_HOST', 'Only the host can update auction settings')

      const inputRules = parsed.data.rules
      const validation = validateModeConfiguration(room.format as AuctionFormat, inputRules)
      if (!validation.valid) {
        return failAck('VALIDATION', validation.errors.join('; '))
      }

      await db.$transaction([
        db.ruleProfile.update({
          where: { id: room.ruleProfileId },
          data: {
            purse: inputRules.purse,
            minSquad: inputRules.minSquad,
            maxSquad: inputRules.maxSquad,
            maxOverseas: inputRules.maxOverseas,
            bidTiersJson: JSON.stringify(inputRules.bidTiers),
            bidSeconds: inputRules.bidSeconds,
            extensionSeconds: inputRules.extensionSeconds,
            nominationSeconds: inputRules.nominationSeconds,
            allowSpectators: inputRules.allowSpectators,
            spectatorChat: inputRules.spectatorChat,
            enforceMinSquadReserve: inputRules.enforceMinSquadReserve,
            marqueeFirst: inputRules.marqueeFirst,
          },
        }),
        db.roomEvent.create({
          data: {
            roomId: room.id,
            type: ROOM_EVENTS.RULES_UPDATED,
            payloadJson: JSON.stringify({
              updatedBy: participant?.displayName ?? 'Host',
              rules: inputRules,
            }),
          },
        }),
      ])

      // Reset readiness when configuration changes
      clearRoomReady(room.id)

      emitToRoom(room.code, 'room:participants', { participants: await participantsDTO(room.id) })
      await broadcastRoomState(room.code)
      console.log(`[engine] host updated rules for room ${room.code}`)
      return { ok: true }
    }),
  )

  // 11b ─ retention:set ────────────────────────────────────────────────────────
  socket.on('retention:set', (p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({
        where: { code },
        include: { ruleProfile: true },
      })
      if (!room) return failAck('NOT_FOUND', 'Room not found')
      if (room.status !== 'LOBBY') return failAck('AUCTION_STARTED', 'Cannot modify retention after auction has started')

      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!participant) return failAck('NOT_IN_ROOM', 'You are not in this room')

      const franchiseId = p?.franchiseId
      if (!franchiseId) return failAck('INVALID_PAYLOAD', 'Franchise ID is required')

      const host = isHost(room, participant)
      const isClaimant = participant.franchiseId === franchiseId
      if (!host && !isClaimant) {
        return failAck('NOT_AUTHORIZED', 'You can only configure retention for your claimed franchise')
      }

      const playerSubmissions = Array.isArray(p?.playerSubmissions) ? p.playerSubmissions : []
      try {
        await setFranchiseRetentions(room.id, franchiseId, playerSubmissions)
        await broadcastRoomState(room.code)
        console.log(`[engine] retention updated for franchise ${franchiseId} in room ${room.code}`)
        return { ok: true }
      } catch (err: any) {
        return failAck('VALIDATION_ERROR', err.message || 'Failed to update retention')
      }
    }),
  )

  // 11c ─ retention:finalize ───────────────────────────────────────────────────
  socket.on('retention:finalize', (_p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code } })
      if (!room) return failAck('NOT_FOUND', 'Room not found')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!isHost(room, participant)) return failAck('NOT_HOST', 'Only the host can finalize retentions')

      try {
        await finalizeRoomRetentions(room.id)
        await broadcastRoomState(room.code)
        console.log(`[engine] retentions finalized for room ${room.code}`)
        return { ok: true }
      } catch (err: any) {
        return failAck('ERROR', err.message || 'Failed to finalize retentions')
      }
    }),
  )

  // 11d ─ retention:apply_preset ───────────────────────────────────────────────
  socket.on('retention:apply_preset', (_p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code } })
      if (!room) return failAck('NOT_FOUND', 'Room not found')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!isHost(room, participant)) return failAck('NOT_HOST', 'Only the host can apply preset retentions')

      try {
        await applyPresetRetentions(room.id)
        await broadcastRoomState(room.code)
        console.log(`[engine] applied verified IPL 2025 preset retentions for room ${room.code}`)
        return { ok: true }
      } catch (err: any) {
        return failAck('ERROR', err.message || 'Failed to apply preset retentions')
      }
    }),
  )

  // 12 ─ host:close_room ──────────────────────────────────────────────────────
  socket.on('host:close_room', (p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const parsed = closeRoomSchema.safeParse(p ?? {})
      if (!parsed.success) return failAck('INVALID_PAYLOAD', 'Invalid close request')
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!isHost(room, participant)) return failAck('NOT_HOST', 'Only the host can close the room')
      if (room.status === 'CLOSED') return { ok: true } // idempotent
      const reason = parsed.data.reason?.trim() || 'The host closed this room'
      await db.$transaction([
        db.room.update({
          where: { id: room.id },
          data: { status: 'CLOSED', closedAt: new Date(), phase: null, currentDeadline: null, currentLotId: null },
        }),
        db.roomEvent.create({
          data: { roomId: room.id, type: ROOM_EVENTS.ROOM_CLOSED, payloadJson: JSON.stringify({ reason }) },
        }),
      ])
      const rt = runtimes.get(room.id)
      if (rt) {
        await rt.persistQueue
        clearTimer(rt)
        rt.status = 'COMPLETED'
        rt.phase = null
        rt.deadlineAt = null
        codeToRoomId.delete(room.code)
        runtimes.delete(room.id)
      }
      emitToRoom(room.code, 'room:closed', { reason })
      console.log(`[engine] room ${room.code} closed by host: ${reason}`)
      // Politely disconnect everyone in the room once the payload has flushed.
      const io = ctx.io
      setTimeout(() => {
        const set = ctx.roomSockets.get(room.code)
        if (!io || !set) return
        for (const sid of [...set]) io.sockets.sockets.get(sid)?.disconnect(true)
      }, 400)
      return { ok: true }
    }),
  )

  // 13 ─ room:leave_room ──────────────────────────────────────────────────────
  socket.on('room:leave_room', (_p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      if (room.status === 'CLOSED') return failAck('ROOM_CLOSED', 'This room has been closed')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!participant) return failAck('NOT_PARTICIPANT', 'You are not in this room')
      if (isHost(room, participant)) {
        return failAck('HOST_CANNOT_LEAVE', 'The host cannot leave their own room — close it instead')
      }
      const inLobby = room.status === 'LOBBY'
      clearParticipantReady(room.id, participant.id)
      await db.$transaction([
        db.participant.update({
          where: { id: participant.id },
          data: { isActive: false, ...(inLobby ? { franchiseId: null } : {}) },
        }),
        db.roomEvent.create({
          data: {
            roomId: room.id,
            type: ROOM_EVENTS.PARTICIPANT_LEFT,
            payloadJson: JSON.stringify({
              participantId: participant.id,
              displayName: participant.displayName,
              franchiseId: participant.franchiseId,
            }),
          },
        }),
      ])
      leaveRoom(socket, room.code)
      presenceLeft(room.code, socket.id)
      emitToRoom(room.code, 'room:participants', { participants: await participantsDTO(room.id) })
      return { ok: true }
    }),
  )

  // 14 ─ chat:send ────────────────────────────────────────────────────────────
  socket.on('chat:send', (p, ack) =>
    handle(ack, async (): Promise<Ack> => {
      const sessionId = await auth()
      const parsed = chatSchema.safeParse(p ?? {})
      if (!parsed.success) return failAck('INVALID_PAYLOAD', 'Message must be 1–240 characters')
      if (!limiter.check(`chat:${socket.id}`, RATE_LIMITS.chatPerWindow, RATE_LIMITS.chatWindowMs)) {
        return failAck('RATE_LIMITED', 'You are chatting too quickly — take a breath')
      }
      const code = requireRoomCode(socket)
      const room = await db.room.findUnique({ where: { code }, include: { ruleProfile: true } })
      if (!room) return failAck('NOT_FOUND', 'That room no longer exists')
      if (room.status === 'CLOSED') return failAck('ROOM_CLOSED', 'This room has been closed')
      const participant = await db.participant.findUnique({
        where: { roomId_sessionId: { roomId: room.id, sessionId } },
      })
      if (!participant) return failAck('NOT_PARTICIPANT', 'Join the room to chat')
      if (!participant.isActive) return failAck('INACTIVE', 'You are no longer active in this room')
      if (participant.role === 'SPECTATOR' && !room.ruleProfile.spectatorChat) {
        return failAck('CHAT_DISABLED', 'Spectator chat is switched off in this room')
      }
      // Sanitize: strip control characters, collapse whitespace, hard cap length.
      const text = parsed.data.text
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, CHAT_LEN_MAX)
      if (!text) return failAck('INVALID_MESSAGE', 'Nothing to send')
      const row = await db.chatMessage.create({
        data: {
          roomId: room.id,
          participantId: participant.id,
          participantName: participant.displayName,
          participantRole: participant.role,
          franchiseId: participant.franchiseId,
          text,
        },
      })
      emitToRoom(room.code, 'chat:new', {
        id: row.id,
        participantId: participant.id,
        participantName: participant.displayName,
        participantRole: participant.role as ParticipantRole,
        franchiseId: participant.franchiseId,
        text,
        at: row.createdAt.getTime(),
      })
      return { ok: true }
    }),
  )

  // ── disconnect: registry cleanup + activity recompute ──────────────────────
  // NOTE: socket.io clears `socket.rooms` in _cleanup() BEFORE the 'disconnect'
  // event fires, so the affected rooms must be captured in 'disconnecting'.
  socket.on('disconnecting', () => {
    socket.data.affectedRooms = [...socket.rooms]
      .filter((r) => r.startsWith('room:'))
      .map((r) => r.slice('room:'.length))
  })

  socket.on('disconnect', () => {
    limiter.forget(socket.id)
    const sessionId = ctx.socketSession.get(socket.id) ?? null
    ctx.socketSession.delete(socket.id)

    const affectedRooms = socket.data.affectedRooms ?? (socket.data.roomCode ? [socket.data.roomCode] : [])
    socket.data.affectedRooms = undefined
    socket.data.roomCode = undefined
    for (const code of affectedRooms) {
      const set = ctx.roomSockets.get(code)
      if (set) {
        set.delete(socket.id)
        if (set.size === 0) ctx.roomSockets.delete(code)
      }
      presenceLeft(code, socket.id)
    }
    if (!sessionId) return

    // A participant stays "active" while at least one of their sockets lives.
    // NOTE: franchises are NEVER released on disconnect — the participant row
    // keeps the claim so they can reconnect mid-auction (or rejoin via link).
    void (async () => {
      for (const code of affectedRooms) {
        try {
          const room = await db.room.findUnique({ where: { code }, select: { id: true } })
          if (!room) continue
          const p = await db.participant.findUnique({
            where: { roomId_sessionId: { roomId: room.id, sessionId } },
          })
          if (!p || !p.isActive) continue
          const stillConnected = [...(ctx.roomSockets.get(code) ?? [])].some(
            (sid) => ctx.socketSession.get(sid) === sessionId,
          )
          if (!stillConnected) {
            clearParticipantReady(room.id, p.id)
            const rt = runtimes.get(room.id)
            if (rt) {
              const cached = rt.participantsBySession.get(sessionId)
              if (cached) cached.isActive = false
            }
            await db.participant.update({ where: { id: p.id }, data: { isActive: false, lastSeenAt: new Date() } })
            emitToRoom(code, 'room:participants', { participants: await participantsDTO(room.id) })
            console.log(`[engine] ${p.displayName} went inactive in room ${code} (all tabs closed)`)
          }
        } catch (e) {
          console.error(`[engine] disconnect cleanup error room ${code}:`, e)
        }
      }
    })()
  })
}
