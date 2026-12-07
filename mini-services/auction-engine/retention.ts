import { db } from './db'
import {
  VERIFIED_IPL_2025_RETENTIONS,
  OFFICIAL_RETENTION_SLABS,
  calculateTotalRetentionDeduction,
  validateRetentionList,
} from '../../shared/retention'
import type { RetentionRecordDTO, FranchiseRetentionSummaryDTO } from '../../shared/types'

/**
 * Initializes or applies the official IPL 2025 preset retention dataset to an auction room.
 * Strictly idempotent: reinitialization does not create duplicate entries or duplicate deductions.
 */
export async function applyPresetRetentions(roomId: string) {
  const room = await db.room.findUnique({
    where: { id: roomId },
    include: { ruleProfile: true },
  })
  if (!room) throw new Error('Room not found')
  if (room.status !== 'LOBBY') throw new Error('Cannot apply retentions after auction has started')

  const franchiseIds: string[] = JSON.parse(room.franchiseIdsJson || '[]')
  const franchises = await db.franchise.findMany({
    where: { id: { in: franchiseIds } },
  })

  // Load all master players needed for matching
  const allPlayers = await db.player.findMany({
    select: { id: true, key: true, name: true, isOverseas: true, isCapped: true },
  })
  const playerByKey = new Map(allPlayers.map((p) => [p.key, p]))

  await db.$transaction(async (tx) => {
    // Clean existing retentions and retained squads for this room
    await tx.roomRetention.deleteMany({ where: { roomId: room.id } })
    await tx.squadEntry.deleteMany({
      where: { roomId: room.id, acquisitionType: 'RETAINED' },
    })

    for (const f of franchises) {
      const presetData = VERIFIED_IPL_2025_RETENTIONS[f.shortName]
      if (!presetData) continue

      for (const ret of presetData.retentions) {
        const player = playerByKey.get(ret.playerKey)
        if (!player) {
          console.warn(`[Retention] Player key '${ret.playerKey}' not found in master database`)
          continue
        }

        // 1. Create RoomRetention record
        await tx.roomRetention.create({
          data: {
            roomId: room.id,
            franchiseId: f.id,
            playerId: player.id,
            retentionOrder: ret.order,
            price: ret.price,
            isUncapped: ret.isUncapped,
            isFinalized: true,
            season: 2025,
            provenance: 'OFFICIAL_PRESET',
          },
        })

        // 2. Create SquadEntry record with acquisitionType 'RETAINED'
        await tx.squadEntry.create({
          data: {
            roomId: room.id,
            franchiseId: f.id,
            playerId: player.id,
            lotId: null,
            price: ret.price,
            acquisitionType: 'RETAINED',
          },
        })
      }
    }
  })
}

/**
 * Updates retention selections for a specific franchise in an auction room (OPTIONAL policy).
 */
export async function setFranchiseRetentions(
  roomId: string,
  franchiseId: string,
  playerSubmissions: Array<{ playerId: string; price?: number; isUncapped?: boolean }>
) {
  const room = await db.room.findUnique({
    where: { id: roomId },
    include: { ruleProfile: true },
  })
  if (!room) throw new Error('Room not found')
  if (room.status !== 'LOBBY') throw new Error('Cannot modify retention once auction has started')

  const maxRetentions = (room.ruleProfile as any).maxRetentions || 6

  if (playerSubmissions.length > maxRetentions) {
    throw new Error(`Exceeded maximum retention limit of ${maxRetentions} players`)
  }

  // Check duplicate player IDs in submission
  const uniqueIds = new Set(playerSubmissions.map((p) => p.playerId))
  if (uniqueIds.size !== playerSubmissions.length) {
    throw new Error('Duplicate player in retention selection')
  }

  // Check if any of these players are already retained by another franchise in this room
  const alreadyRetainedOther = await db.roomRetention.findFirst({
    where: {
      roomId: room.id,
      playerId: { in: [...uniqueIds] },
      franchiseId: { not: franchiseId },
    },
  })
  if (alreadyRetainedOther) {
    throw new Error('One or more selected players are already retained by another franchise')
  }

  // Load player records to validate eligibility and calculate pricing
  const players = await db.player.findMany({
    where: { id: { in: [...uniqueIds] } },
  })
  if (players.length !== uniqueIds.size) {
    throw new Error('One or more selected players do not exist in the master database')
  }

  const ineligible = players.find((p) => p.isAuctionEligible === false)
  if (ineligible) {
    throw new Error(`Player ${ineligible.name} is retired/ineligible and cannot be retained`)
  }

  const playerMap = new Map(players.map((p) => [p.id, p]))

  let cappedCount = 0
  const preparedRetentions = playerSubmissions.map((sub, idx) => {
    const p = playerMap.get(sub.playerId)!
    const isUncapped = sub.isUncapped ?? !p.isCapped
    let price = sub.price

    if (price === undefined || price <= 0) {
      if (isUncapped) {
        price = OFFICIAL_RETENTION_SLABS.uncapped
      } else {
        const slab = OFFICIAL_RETENTION_SLABS.capped[cappedCount] ?? 1000
        cappedCount++
        price = slab
      }
    }

    return {
      playerId: sub.playerId,
      isOverseas: p.isOverseas,
      isUncapped,
      price,
      order: idx + 1,
    }
  })

  const validation = validateRetentionList(preparedRetentions, {
    startingPurse: room.ruleProfile.purse,
    maxRetentions,
    maxOverseas: room.ruleProfile.maxOverseas,
  })
  if (!validation.valid) {
    throw new Error(validation.errors.join('; '))
  }

  await db.$transaction(async (tx) => {
    await tx.roomRetention.deleteMany({
      where: { roomId: room.id, franchiseId },
    })
    await tx.squadEntry.deleteMany({
      where: { roomId: room.id, franchiseId, acquisitionType: 'RETAINED' },
    })

    for (const r of preparedRetentions) {
      await tx.roomRetention.create({
        data: {
          roomId: room.id,
          franchiseId,
          playerId: r.playerId,
          retentionOrder: r.order,
          price: r.price,
          isUncapped: r.isUncapped,
          isFinalized: false,
          season: 2025,
          provenance: 'CUSTOM',
        },
      })

      await tx.squadEntry.create({
        data: {
          roomId: room.id,
          franchiseId,
          playerId: r.playerId,
          lotId: null,
          price: r.price,
          acquisitionType: 'RETAINED',
        },
      })
    }
  })
}

/**
 * Finalizes all retentions in a room.
 */
export async function finalizeRoomRetentions(roomId: string) {
  const room = await db.room.findUnique({ where: { id: roomId } })
  if (!room) throw new Error('Room not found')
  if (room.status !== 'LOBBY') throw new Error('Auction already started')

  await db.roomRetention.updateMany({
    where: { roomId },
    data: { isFinalized: true },
  })
}
