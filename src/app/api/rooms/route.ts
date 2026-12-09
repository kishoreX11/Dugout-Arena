import { randomInt, randomUUID } from 'crypto'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { fail, ok, zodFail } from '@/lib/api'
import { getOrCreateSession, identityFor } from '@/lib/session'
import { checkRate } from '@/lib/rate-limit'
import { createRoomSchema } from '@shared/validation'
import {
  FRANCHISE_MAX,
  FRANCHISE_MIN,
  RATE_LIMITS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  ROOM_EVENTS,
  TOTAL_PLAYERS_IN_CATALOG,
} from '@shared/constants'
import { VERIFIED_IPL_2025_RETENTIONS } from '@shared/retention'
import { isValidMode, validateModeConfiguration } from '@shared/modes'
import { summarizeRoom } from './_lib/summary'

export const dynamic = 'force-dynamic'

/**
 * Generate a cryptographically secure 6-character room code from the unambiguous alphabet.
 */
function randomRoomCode(): string {
  let code = ''
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[randomInt(0, ROOM_CODE_ALPHABET.length)]
  }
  return code
}

const DISCOVERY_STATUSES = ['LOBBY', 'LIVE', 'PAUSED', 'COMPLETED'] as const

/**
 * POST /api/rooms — create a room (the caller becomes its host).
 * Body validated by createRoomSchema (shared zod, same rules the engine sees).
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getOrCreateSession()
    if (!checkRate(`room:create:${session.id}`, RATE_LIMITS.roomCreatePerHour, 60 * 60 * 1000)) {
      return fail('RATE_LIMITED', 'Easy there, commissioner — you can create 6 auctions per hour', 429)
    }
    const identity = await identityFor(session)

    const body = await req.json().catch(() => null)
    const parsed = createRoomSchema.safeParse(body)
    if (!parsed.success) return zodFail(parsed.error as unknown as Parameters<typeof zodFail>[0])
    const input = parsed.data

    if (!isValidMode(input.format)) {
      return fail('VALIDATION', 'Unsupported auction mode', 422)
    }

    const modeValidation = validateModeConfiguration(input.format, input.rules)
    if (!modeValidation.valid) {
      return fail('VALIDATION', modeValidation.errors.join('; '), 422)
    }

    if (input.poolSize > TOTAL_PLAYERS_IN_CATALOG) {
      return fail('VALIDATION', `Pool size can't exceed the ${TOTAL_PLAYERS_IN_CATALOG} players in the catalog`, 422)
    }

    // Every franchise key must exist (duplicates reject; unknown keys fail).
    const uniqueKeys = [...new Set(input.franchiseKeys)]
    if (uniqueKeys.length !== input.franchiseKeys.length) {
      return fail('VALIDATION', 'Duplicate franchises selected — each team may only appear once', 422)
    }
    if (uniqueKeys.length < FRANCHISE_MIN || uniqueKeys.length > FRANCHISE_MAX) {
      return fail('VALIDATION', `Select between ${FRANCHISE_MIN} and ${FRANCHISE_MAX} franchises`, 422)
    }

    const franchises = await db.franchise.findMany({
      where: { key: { in: uniqueKeys } },
      orderBy: { order: 'asc' }, // canonical team order, persisted in franchiseIdsJson
      select: { id: true, shortName: true },
    })
    if (franchises.length !== uniqueKeys.length) {
      return fail('VALIDATION', 'One or more selected franchises do not exist in the catalog', 422)
    }

    const franchiseIds = franchises.map((f) => f.id)

    // Preload preset retention lookup once outside the transaction so room creation
    // avoids 100+ sequential round-trips over remote PostgreSQL.
    const presetEntries: Array<{
      franchiseId: string
      playerId: string
      retentionOrder: number
      price: number
      isUncapped: boolean
    }> = []

    if (input.rules.retentionPolicy === 'PRESET') {
      const neededKeys = new Set<string>()
      for (const f of franchises) {
        const preset = VERIFIED_IPL_2025_RETENTIONS[f.shortName]
        if (!preset) continue
        for (const ret of preset.retentions) neededKeys.add(ret.playerKey)
      }
      if (neededKeys.size > 0) {
        const presetPlayers = await db.player.findMany({
          where: { key: { in: [...neededKeys] } },
          select: { id: true, key: true },
        })
        const playerByKey = new Map(presetPlayers.map((p) => [p.key, p.id]))
        for (const f of franchises) {
          const preset = VERIFIED_IPL_2025_RETENTIONS[f.shortName]
          if (!preset) continue
          for (const ret of preset.retentions) {
            const pid = playerByKey.get(ret.playerKey)
            if (!pid) continue
            presetEntries.push({
              franchiseId: f.id,
              playerId: pid,
              retentionOrder: ret.order,
              price: ret.price,
              isUncapped: ret.isUncapped,
            })
          }
        }
      }
    }

    // Atomically create RuleProfile, Room, Host Participant, and initial RoomEvent.
    // Retries code generation if an unlikely code collision occurs during concurrent creation.
    let createdRoomCode: string | null = null
    const maxRetries = 10

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const candidateCode = randomRoomCode()
      const hostId = randomUUID()
      try {
        // Single nested write executes atomically without holding an interactive
        // transaction handle across remote Neon PgBouncer round-trips (prevents P2028).
        const room = await db.room.create({
          data: {
            code: candidateCode,
            name: input.name,
            isPublic: input.isPublic,
            format: input.format,
            hostSessionId: session.id,
            hostParticipantId: hostId,
            franchiseIdsJson: JSON.stringify(franchiseIds),
            poolSize: input.poolSize,
            status: 'LOBBY',
            ruleProfile: {
              create: {
                name: input.format === 'MEGA' ? 'Custom Mega' : 'Custom Mini',
                version: 1,
                format: input.format,
                purse: input.rules.purse,
                minSquad: input.rules.minSquad,
                maxSquad: input.rules.maxSquad,
                maxOverseas: input.rules.maxOverseas,
                bidTiersJson: JSON.stringify(input.rules.bidTiers),
                bidSeconds: input.rules.bidSeconds,
                extensionSeconds: input.rules.extensionSeconds,
                nominationSeconds: input.rules.nominationSeconds,
                allowSpectators: input.rules.allowSpectators,
                spectatorChat: input.rules.spectatorChat,
                enforceMinSquadReserve: input.rules.enforceMinSquadReserve,
                marqueeFirst: input.rules.marqueeFirst,
                retentionPolicy: input.rules.retentionPolicy ?? 'NONE',
                maxRetentions: input.rules.maxRetentions ?? 6,
                retentionReferenceSeason: input.rules.retentionReferenceSeason ?? 2025,
              },
            },
            participants: {
              create: {
                id: hostId,
                sessionId: session.id,
                userId: session.userId,
                displayName: identity.displayName,
                role: 'HOST',
              },
            },
            ...(presetEntries.length > 0
              ? {
                  retentions: {
                    createMany: {
                      data: presetEntries.map((entry) => ({
                        franchiseId: entry.franchiseId,
                        playerId: entry.playerId,
                        retentionOrder: entry.retentionOrder,
                        price: entry.price,
                        isUncapped: entry.isUncapped,
                        isFinalized: true,
                        season: 2025,
                        provenance: 'OFFICIAL_PRESET',
                      })),
                    },
                  },
                  squadEntries: {
                    createMany: {
                      data: presetEntries.map((entry) => ({
                        franchiseId: entry.franchiseId,
                        playerId: entry.playerId,
                        lotId: null,
                        price: entry.price,
                        acquisitionType: 'RETAINED',
                      })),
                    },
                  },
                }
              : {}),
            events: {
              create: {
                type: ROOM_EVENTS.ROOM_CREATED,
                payloadJson: JSON.stringify({
                  hostName: identity.displayName,
                  name: input.name,
                  format: input.format,
                  isPublic: input.isPublic,
                }),
              },
            },
          },
          select: { code: true },
        })

        createdRoomCode = room.code
        break
      } catch (err: unknown) {
        const isClash =
          err instanceof Error &&
          (err.message === 'CODE_CLASH' || (err as { code?: string }).code === 'P2002')
        if (isClash) {
          continue
        }
        throw err
      }
    }

    if (!createdRoomCode) {
      return fail('INTERNAL', 'Could not allocate a unique room code — please try again', 500)
    }

    return ok({ code: createdRoomCode })
  } catch (err) {
    console.error('[API /api/rooms POST error]', err)
    return fail('INTERNAL', 'Failed to create room — please try again', 500)
  }
}

/**
 * GET /api/rooms — public discovery list.
 * ?search=&status=LOBBY|LIVE|PAUSED|COMPLETED&format=MEGA|MINI
 */
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const search = (sp.get('search') ?? '').trim().slice(0, 60)
    const statusParam = sp.get('status') ?? ''
    const formatParam = sp.get('format') ?? ''

    const status = DISCOVERY_STATUSES.find((s) => s === statusParam) ?? null
    const format = formatParam === 'MEGA' || formatParam === 'MINI' ? formatParam : null

    const rooms = await db.room.findMany({
      where: {
        isPublic: true,
        status: { not: 'CLOSED' },
        ...(status ? { status } : {}),
        ...(format ? { format } : {}),
        // PostgreSQL requires explicit case-insensitive mode.
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { code: { contains: search.toUpperCase(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      // ALL participants ever — summarizeRoom keeps live counts isActive-based
      // but derives host name + claimed-team count ever-based (honest even when
      // an owner has briefly closed their tabs).
      include: { ruleProfile: true, participants: true },
      orderBy: { createdAt: 'desc' },
      take: 60,
    })

    // Live sales first, then open lobbies, then the rest by recency (stable
    // sort keeps the createdAt-desc order inside each band).
    const priority = (s: string): number => (s === 'LIVE' ? 0 : s === 'LOBBY' ? 1 : 2)
    rooms.sort((a, b) => priority(a.status) - priority(b.status))

    return ok({ rooms: rooms.map(summarizeRoom) })
  } catch (err) {
    console.error('[API /api/rooms GET error]', err)
    return fail('INTERNAL', 'Failed to fetch public rooms', 500)
  }
}
