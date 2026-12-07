/**
 * Shared room-summary mapper for the /api/rooms/** routes (private folder —
 * Next.js excludes underscore directories from routing).
 *
 * Exposes only the non-sensitive RoomSummaryDTO fields (safe for pre-join
 * previews of private rooms) plus a spectator count for discovery cards.
 *
 * Derivation rules (deliberate):
 * - hostName and teamCount are EVER-based (from every participant ever seated):
 *   a host who closed their tabs is still the host, and a claimed franchise
 *   stays claimed while its owner is offline (the engine locks it).
 * - participantCount and spectatorCount are NOW-based (isActive) — they
 *   describe who is at the table right now.
 * Routes that pass an already-active-filtered participant set get identical
 * live counts; routes that pass everyone get honest host/team names too.
 */
import { Prisma } from '@prisma/client'
import type { AuctionFormat, RoomStatus, RoomSummaryDTO } from '@shared/types'

export type RoomForSummary = Prisma.RoomGetPayload<{
  include: { ruleProfile: true; participants: true }
}>

export type RoomSummary = RoomSummaryDTO & { spectatorCount: number }

export function summarizeRoom(room: RoomForSummary): RoomSummary {
  let maxTeams = 0
  try {
    const ids = JSON.parse(room.franchiseIdsJson) as unknown
    if (Array.isArray(ids)) maxTeams = ids.length
  } catch {
    maxTeams = 0
  }

  const active = room.participants.filter((p) => p.isActive)
  // Host + claimed teams are ever-based (see doc comment above).
  const host = room.participants.find((p) => p.role === 'HOST')

  return {
    code: room.code,
    name: room.name,
    status: room.status as RoomStatus,
    format: room.format as AuctionFormat,
    isPublic: room.isPublic,
    hostName: host?.displayName ?? 'Host',
    participantCount: active.length,
    teamCount: room.participants.filter((p) => p.franchiseId !== null).length,
    maxTeams,
    purse: room.ruleProfile.purse,
    poolSize: room.poolSize,
    createdAt: room.createdAt.getTime(),
    startedAt: room.startedAt ? room.startedAt.getTime() : null,
    spectatorCount: active.filter((p) => p.role === 'SPECTATOR').length,
  }
}
