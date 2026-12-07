/**
 * Dugout Arena engine — shared runtime context: typed Socket.IO server handle,
 * socket/session registries and the engine error type.
 *
 * Registries:
 *  - socketSession: socketId → sessionId (auth tickets resolve to sessions)
 *  - roomSockets:   room code → set of socket ids currently joined
 *    (a participant may hold several sockets/tabs; activity is recomputed
 *     from this registry on disconnect)
 */
import type { Server, Socket } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/types'

export interface SocketData {
  /** Resolves once ticket auth completes (null when it failed). */
  authReady?: Promise<string | null>
  sessionId?: string
  roomCode?: string
  /**
   * Room codes captured in the 'disconnecting' event — socket.io clears
   * `socket.rooms` before 'disconnect' fires, so the disconnect handler reads
   * them from here.
   */
  affectedRooms?: string[]
}

export type IOServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>
export type PuSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>

/** Coded engine error — mapped to a safe ack payload by the handler wrapper. */
export class EngineError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

export const ctx = {
  io: null as IOServer | null,
  /** socketId → sessionId */
  socketSession: new Map<string, string>(),
  /** room code → socket ids joined to that room */
  roomSockets: new Map<string, Set<string>>(),
  /** roomId → set of participantIds marked ready */
  roomReadyParticipants: new Map<string, Set<string>>(),
}

export function isParticipantReady(roomId: string, participantId: string): boolean {
  return ctx.roomReadyParticipants.get(roomId)?.has(participantId) ?? false
}

export function setParticipantReady(roomId: string, participantId: string, ready: boolean): void {
  let set = ctx.roomReadyParticipants.get(roomId)
  if (!set) {
    set = new Set()
    ctx.roomReadyParticipants.set(roomId, set)
  }
  if (ready) set.add(participantId)
  else set.delete(participantId)
}

export function clearParticipantReady(roomId: string, participantId: string): void {
  ctx.roomReadyParticipants.get(roomId)?.delete(participantId)
}

export function clearRoomReady(roomId: string): void {
  ctx.roomReadyParticipants.delete(roomId)
}

export function setIO(io: IOServer): void {
  ctx.io = io
}

export function roomName(code: string): string {
  return `room:${code}`
}

/** Type-safe broadcast to every socket joined to a room. */
export function emitToRoom<Ev extends keyof ServerToClientEvents>(
  code: string,
  ev: Ev,
  ...args: Parameters<ServerToClientEvents[Ev]>
): void {
  if (!ctx.io) return
  ctx.io.to(roomName(code)).emit(ev, ...args)
}
