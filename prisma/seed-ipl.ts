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

  // 2. Seed Players, PlayerSeasons, and FranchiseHistories
  let importedCount = 0
  let updatedCount = 0

  for (const p of data.players) {
    const setId = setMap.get(p.setKey) ?? null
    const statsJson = JSON.stringify(p.stats)
    const modesJson = JSON.stringify(p.applicableModes)

    const existing = await db.player.findUnique({ where: { key: p.key } })

    let playerRecord
    if (!existing) {
      playerRecord = await db.player.create({
        data: {
          key: p.key,
          name: p.name,
          shortName: p.shortName,
          role: p.role,
          secondaryRole: p.secondaryRole,
          nationality: p.nationality,
          isOverseas: p.isOverseas,
          isCapped: p.isCapped,
          battingStyle: p.battingStyle,
          bowlingStyle: p.bowlingStyle,
          basePrice: p.basePrice,
          rating: p.rating,
          isMarquee: p.isMarquee,
          isAuctionEligible: p.isAuctionEligible,
          applicableModesJson: modesJson,
          playerSetId: setId,
          debutSeason: p.debutSeason,
          lastSeason: p.lastSeason,
          statsJson: statsJson,
        },
      })
      importedCount++
    } else {
      playerRecord = await db.player.update({
        where: { key: p.key },
        data: {
          name: p.name,
          shortName: p.shortName,
          role: p.role,
          secondaryRole: p.secondaryRole,
          nationality: p.nationality,
          isOverseas: p.isOverseas,
          isCapped: p.isCapped,
          battingStyle: p.battingStyle,
          bowlingStyle: p.bowlingStyle,
          basePrice: p.basePrice,
          rating: p.rating,
          isMarquee: p.isMarquee,
          isAuctionEligible: p.isAuctionEligible,
          applicableModesJson: modesJson,
          playerSetId: setId,
          debutSeason: p.debutSeason,
          lastSeason: p.lastSeason,
          statsJson: statsJson,
        },
      })
      updatedCount++
    }

    // 3. Upsert PlayerSeasons
    for (const s of p.seasons) {
      await db.playerSeason.upsert({
        where: {
          playerId_season_franchiseKey: {
            playerId: playerRecord.id,
            season: s.season,
            franchiseKey: s.franchise,
          },
        },
        create: {
          playerId: playerRecord.id,
          season: s.season,
          franchiseKey: s.franchise,
          matches: s.matches,
          runs: s.runs,
          wickets: s.wickets,
          battingAverage: s.battingAverage ?? null,
          strikeRate: s.strikeRate ?? null,
          economy: s.economy ?? null,
          bowlingAverage: s.bowlingAverage ?? null,
        },
        update: {
          matches: s.matches,
          runs: s.runs,
          wickets: s.wickets,
          battingAverage: s.battingAverage ?? null,
          strikeRate: s.strikeRate ?? null,
          economy: s.economy ?? null,
          bowlingAverage: s.bowlingAverage ?? null,
        },
      })
    }

    // 4. Upsert FranchiseHistories
    for (const fh of p.franchiseHistories) {
      await db.playerFranchiseHistory.upsert({
        where: {
          playerId_franchiseKey: {
            playerId: playerRecord.id,
            franchiseKey: fh.franchiseKey,
          },
        },
        create: {
          playerId: playerRecord.id,
          franchiseKey: fh.franchiseKey,
          seasonsJson: JSON.stringify(fh.seasons),
        },
        update: {
          seasonsJson: JSON.stringify(fh.seasons),
        },
      })
    }
  }

  const finalCount = await db.player.count()
  console.log(`🎉 [IPL Seeder] Finished: ${importedCount} created, ${updatedCount} updated.`)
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
