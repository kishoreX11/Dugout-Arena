/**
 * Dugout Arena engine — live presence (runtime-only, never persisted).
 *
 * "Online" = a participant of this room with at least one connected socket.
 * The registry is keyed by participantId and holds the set of their sockets,
 * so two tabs count as one person. Participants who never joined (viewers
 * without a Participant row) are not tracked — they have no name to show.
 *
 * Two views are derived from the same registry:
 *  - `watching` — SPECTATOR-role participants (the "watching now" list).
 *  - `online`   — HOST/PLAYER participants (live dots at the table).
 *
 * The visible sets are announced to the room via `room:presence` whenever
 * they CHANGE (a person joins, their last tab closes, or a player claims /
 * switches franchise). Tab-level churn of an already-online person stays
 * silent. No DB writes; hot reload resets the registry and clients
 * re-register via room:hello / room:join_request.
 */
import { emitToRoom } from './context'
import type { OnlineParticipantDTO, ParticipantRole, PresenceDTO, WatchingSpectatorDTO } from '../../shared/types'

interface OnlineEntry {
  name: string
  role: ParticipantRole
  franchiseId: string | null
  sockets: Set<string>
}

/** room code → participantId → entry */
const online = new Map<string, Map<string, OnlineEntry>>()

export function presenceOf(code: string): PresenceDTO {
  const room = online.get(code)
  const watching: WatchingSpectatorDTO[] = []
  const players: OnlineParticipantDTO[] = []
  if (room) {
    for (const [id, e] of room) {
      if (e.role === 'SPECTATOR') watching.push({ id, name: e.name })
      else players.push({ id, name: e.name, role: e.role, franchiseId: e.franchiseId })
    }
  }
  return { watching, online: players }
}

/**
 * Register a connected participant socket (any role). Broadcasts
 * `room:presence` only when the visible sets changed (first tab of this
 * person, or their identity details differ from what was registered).
 */
export function presenceJoined(
  code: string,
  participant: { id: string; displayName: string; role: string; franchiseId: string | null },
  socketId: string,
): void {
  // Prisma columns are plain strings — narrow to the known roles (unknown
  // roles are treated as spectators so they still show in the watching list).
  const role: ParticipantRole =
    participant.role === 'HOST' || participant.role === 'PLAYER' ? participant.role : 'SPECTATOR'
  let room = online.get(code)
  if (!room) {
    room = new Map()
    online.set(code, room)
  }
  const prev = room.get(participant.id)
  const changed =
    !prev ||
    prev.name !== participant.displayName ||
    prev.role !== role ||
    prev.franchiseId !== participant.franchiseId
  if (!prev) {
    room.set(participant.id, {
      name: participant.displayName,
      role,
      franchiseId: participant.franchiseId,
      sockets: new Set([socketId]),
    })
  } else {
    // Refresh identity (e.g. first hello after a hot reload, a rename, or a
    // claim that happened while this socket was already registered).
    prev.name = participant.displayName
    prev.role = role
    prev.franchiseId = participant.franchiseId
    prev.sockets.add(socketId)
  }
  if (changed) emitToRoom(code, 'room:presence', presenceOf(code))
}

/**
 * A participant claimed / switched franchise — update the registry and
 * re-broadcast so live dots can move with the crest.
 */
export function presenceFranchiseChanged(
  code: string,
  participantId: string,
  franchiseId: string | null,
): void {
  const room = online.get(code)
  const e = room?.get(participantId)
  if (!e || e.franchiseId === franchiseId) return
  e.franchiseId = franchiseId
  emitToRoom(code, 'room:presence', presenceOf(code))
}

/**
 * Drop a socket from the registry (safe for unknown ids — a no-op then).
 * Broadcasts `room:presence` when a person's LAST socket goes away; extra
 * tabs closing stay silent.
 */
export function presenceLeft(code: string, socketId: string): void {
  const room = online.get(code)
  if (!room) return
  for (const [participantId, e] of room) {
    if (!e.sockets.delete(socketId)) continue
    if (e.sockets.size === 0) {
      room.delete(participantId)
      if (room.size === 0) online.delete(code)
      emitToRoom(code, 'room:presence', presenceOf(code))
    }
    return
  }
}
