/**
 * CricArena — IPL Master Database Seeder (2008–2025)
 * Idempotently seeds PlayerSets, 370+ real IPL Players, PlayerSeasons, and Franchise Histories.
 * Zero player photographs / images. Strictly 2008–2025 historical data.
 */

import { PrismaClient } from '@prisma/client'
import * as fs from 'fs'
import * as path from 'path'

const db = new PrismaClient()

interface SeasonData {
  season: number
  franchise: string
  matches: number
  runs: number
  wickets: number
  battingAverage?: number | null
  strikeRate?: number | null
  economy?: number | null
  bowlingAverage?: number | null
}

interface FranchiseHistoryData {
  franchiseKey: string
  seasons: number[]
}

interface PlayerData {
  name: string
  key: string
  shortName?: string
  role: string
  secondaryRole?: string | null
  nationality: string
  isOverseas: boolean
  isCapped: boolean
  battingStyle: string
  bowlingStyle: string
  basePrice: number
  rating: number
  isMarquee: boolean
  isAuctionEligible: boolean
  applicableModes: string[]
  setKey: string
  debutSeason: number
  lastSeason: number
  historicalFranchises: string[]
  stats: Record<string, any>
  seasons: SeasonData[]
  franchiseHistories: FranchiseHistoryData[]
}

interface SetData {
  key: string
  name: string
  category: string
  order: number
  description: string
}

interface DatabasePayload {
  version: string
  cutoffDate: string
  seasonCoverage: [number, number]
  sets: SetData[]
  totalPlayers: number
  players: PlayerData[]
}

export async function seedIplDatabase() {
  console.log('🏏 [IPL Seeder] Starting master IPL database import (2008–2025)...')

  const jsonPath = path.join(process.cwd(), 'prisma', 'data', 'ipl_players_database.json')
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`Master database file not found at ${jsonPath}`)
  }

  const raw = fs.readFileSync(jsonPath, 'utf-8')
  const data: DatabasePayload = JSON.parse(raw)

  console.log(`📋 Loaded ${data.sets.length} sets and ${data.players.length} players from catalog JSON.`)

  // 1. Seed PlayerSets
  const setMap = new Map<string, string>() // key -> id
  for (const s of data.sets) {
    const record = await db.playerSet.upsert({
      where: { key: s.key },
      create: {
        key: s.key,
        name: s.name,
        category: s.category,
        order: s.order,
        description: s.description,
      },
      update: {
        name: s.name,
        category: s.category,
        order: s.order,
        description: s.description,
      },
    })
    setMap.set(s.key, record.id)
  }
  console.log(`✅ Upserted ${setMap.size} player sets.`)

  // 2. Bulk-seed Players (createMany for new, batched updates for existing)
  const existingPlayers = await db.player.findMany({ select: { id: true, key: true } })
  const existingKeys = new Set(existingPlayers.map((p) => p.key))

  const toCreate: Array<{
    key: string
    name: string
    shortName: string | null
    role: string
    secondaryRole: string | null
    nationality: string
    isOverseas: boolean
    isCapped: boolean
    battingStyle: string
    bowlingStyle: string
    basePrice: number
    rating: number
    isMarquee: boolean
    isAuctionEligible: boolean
    applicableModesJson: string
    playerSetId: string | null
    debutSeason: number
    lastSeason: number
    statsJson: string
  }> = []
  const toUpdate: Array<{ key: string; data: (typeof toCreate)[number] }> = []

  for (const p of data.players) {
    const row = {
      key: p.key,
      name: p.name,
      shortName: p.shortName ?? null,
      role: p.role,
      secondaryRole: p.secondaryRole ?? null,
      nationality: p.nationality,
      isOverseas: p.isOverseas,
      isCapped: p.isCapped,
      battingStyle: p.battingStyle,
      bowlingStyle: p.bowlingStyle,
      basePrice: p.basePrice,
      rating: p.rating,
      isMarquee: p.isMarquee,
      isAuctionEligible: p.isAuctionEligible,
      applicableModesJson: JSON.stringify(p.applicableModes),
      playerSetId: setMap.get(p.setKey) ?? null,
      debutSeason: p.debutSeason,
      lastSeason: p.lastSeason,
      statsJson: JSON.stringify(p.stats),
    }
    if (existingKeys.has(p.key)) toUpdate.push({ key: p.key, data: row })
    else toCreate.push(row)
  }

  if (toCreate.length > 0) {
    await db.player.createMany({ data: toCreate, skipDuplicates: true })
  }
  for (let i = 0; i < toUpdate.length; i += 20) {
    const batch = toUpdate.slice(i, i + 20)
    await Promise.all(
      batch.map(({ key, data: row }) => db.player.update({ where: { key }, data: row }))
    )
  }
  console.log(`✅ Players synced: ${toCreate.length} created, ${toUpdate.length} updated.`)

  // Map player key -> id
  const allPlayers = await db.player.findMany({ select: { id: true, key: true } })
  const playerIdByKey = new Map(allPlayers.map((p) => [p.key, p.id]))

  // 3. Batch-insert PlayerSeasons & PlayerFranchiseHistories
  const seasonRows: Array<{
    playerId: string
    season: number
    franchiseKey: string
    matches: number
    runs: number
    wickets: number
    battingAverage: number | null
    strikeRate: number | null
    economy: number | null
    bowlingAverage: number | null
  }> = []
  const historyRows: Array<{
    playerId: string
    franchiseKey: string
    seasonsJson: string
  }> = []

  for (const p of data.players) {
    const playerId = playerIdByKey.get(p.key)
    if (!playerId) continue
    for (const s of p.seasons ?? []) {
      seasonRows.push({
        playerId,
        season: s.season,
        franchiseKey: s.franchise,
        matches: s.matches,
        runs: s.runs,
        wickets: s.wickets,
        battingAverage: s.battingAverage ?? null,
        strikeRate: s.strikeRate ?? null,
        economy: s.economy ?? null,
        bowlingAverage: s.bowlingAverage ?? null,
      })
    }
    for (const fh of p.franchiseHistories ?? []) {
      historyRows.push({
        playerId,
        franchiseKey: fh.franchiseKey,
        seasonsJson: JSON.stringify(fh.seasons),
      })
    }
  }

  for (let i = 0; i < seasonRows.length; i += 500) {
    await db.playerSeason.createMany({ data: seasonRows.slice(i, i + 500), skipDuplicates: true })
  }
  for (let i = 0; i < historyRows.length; i += 500) {
    await db.playerFranchiseHistory.createMany({ data: historyRows.slice(i, i + 500), skipDuplicates: true })
  }

  const finalCount = await db.player.count()
  console.log(`🎉 [IPL Seeder] Finished: ${toCreate.length} created, ${toUpdate.length} updated, ${seasonRows.length} seasons, ${historyRows.length} franchise histories.`)
  console.log(`📊 Total players currently in database: ${finalCount}`)
}

if (require.main === module) {
  seedIplDatabase()
    .catch((err) => {
      console.error('Error seeding IPL database:', err)
      process.exit(1)
    })
    .finally(() => db.$disconnect())
}
