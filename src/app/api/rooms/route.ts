import { randomInt } from 'crypto'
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
      select: { id: true },
    })
    if (franchises.length !== uniqueKeys.length) {
      return fail('VALIDATION', 'One or more selected franchises do not exist in the catalog', 422)
    }

    const franchiseIds = franchises.map((f) => f.id)

    // Atomically create RuleProfile, Room, Host Participant, and initial RoomEvent.
    // Retries code generation if an unlikely code collision occurs during concurrent creation.
    let createdRoomCode: string | null = null
    const maxRetries = 10

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      const candidateCode = randomRoomCode()
      try {
        const room = await db.$transaction(async (tx) => {
          // Check collision inside the transaction
          const existing = await tx.room.findUnique({
            where: { code: candidateCode },
            select: { id: true },
          })
          if (existing) {
            throw new Error('CODE_CLASH')
          }

          // One rule profile per room — created inside the transaction to prevent leaks
          const ruleProfile = await tx.ruleProfile.create({
            data: {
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
          })

          const created = await tx.room.create({
            data: {
              code: candidateCode,
              name: input.name,
              isPublic: input.isPublic,
              format: input.format,
              hostSessionId: session.id,
              ruleProfileId: ruleProfile.id,
              franchiseIdsJson: JSON.stringify(franchiseIds),
              poolSize: input.poolSize,
              status: 'LOBBY',
            },
          })

          // If preset retention policy is selected, initialize verified historical retentions
          if (input.rules.retentionPolicy === 'PRESET') {
            const allMasterPlayers = await tx.player.findMany({ select: { id: true, key: true } })
            const playerByKey = new Map(allMasterPlayers.map((p) => [p.key, p.id]))
            const fullFranchises = await tx.franchise.findMany({ where: { id: { in: franchiseIds } } })

            for (const f of fullFranchises) {
              const preset = VERIFIED_IPL_2025_RETENTIONS[f.shortName]
              if (!preset) continue

              for (const ret of preset.retentions) {
                const pid = playerByKey.get(ret.playerKey)
                if (!pid) continue

                await tx.roomRetention.create({
                  data: {
                    roomId: created.id,
                    franchiseId: f.id,
                    playerId: pid,
                    retentionOrder: ret.order,
                    price: ret.price,
                    isUncapped: ret.isUncapped,
                    isFinalized: true,
                    season: 2025,
                    provenance: 'OFFICIAL_PRESET',
                  },
                })

                await tx.squadEntry.create({
                  data: {
                    roomId: created.id,
                    franchiseId: f.id,
                    playerId: pid,
                    lotId: null,
                    price: ret.price,
                    acquisitionType: 'RETAINED',
                  },
                })
              }
            }
          }

          const host = await tx.participant.create({
            data: {
              roomId: created.id,
              sessionId: session.id,
              userId: session.userId,
              displayName: identity.displayName,
              role: 'HOST',
            },
          })

          await tx.room.update({
            where: { id: created.id },
            data: { hostParticipantId: host.id },
          })

          await tx.roomEvent.create({
            data: {
              roomId: created.id,
              type: ROOM_EVENTS.ROOM_CREATED,
              payloadJson: JSON.stringify({
                hostName: identity.displayName,
                name: input.name,
                format: input.format,
                isPublic: input.isPublic,
              }),
            },
          })

          return created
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
