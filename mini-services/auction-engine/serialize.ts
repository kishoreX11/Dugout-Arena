/**
 * Dugout Arena engine — local DTO serializers.
 *
 * Mirrors src/lib/serialize.ts (the engine must NOT import from src/ — that
 * code is tagged 'server-only' and pulls in Next.js internals). Keep the
 * shapes in sync with shared/types.ts.
 */
import type { Franchise, Player, PlayerSet, RuleProfile } from '@prisma/client'
import type {
  AuctionFormat,
  BidTier,
  FranchiseDTO,
  PlayerDTO,
  PlayerRole,
  PlayerSetDTO,
  PlayerStatsDTO,
  RuleProfileDTO,
} from '../../shared/types'

export function toFranchiseDTO(f: Franchise): FranchiseDTO {
  return {
    id: f.id,
    key: f.key,
    name: f.name,
    city: f.city,
    shortName: f.shortName,
    primaryColor: f.primaryColor,
    secondaryColor: f.secondaryColor,
    order: f.order,
  }
}

export function toPlayerDTO(p: Player): PlayerDTO {
  let stats: PlayerStatsDTO | null = null
  try {
    const raw = JSON.parse(p.statsJson) as Record<string, any>
    stats = {
      matches: raw.matches ?? 0,
      runs: raw.runs,
      battingAverage: raw.battingAverage,
      strikeRate: raw.strikeRate,
      highestScore: raw.highestScore,
      centuries: raw.centuries,
      fifties: raw.fifties,
      wickets: raw.wickets,
      economy: raw.economy,
      bowlingAverage: raw.bowlingAverage,
      bestBowling: raw.bestBowling,
      catches: raw.catches,
      dismissals: raw.dismissals,
    }
  } catch {
    stats = null
  }
  return {
    id: p.id,
    key: p.key,
    name: p.name,
    shortName: p.shortName,
    role: p.role as PlayerRole,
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
    playerSetId: p.playerSetId,
    debutSeason: p.debutSeason,
    lastSeason: p.lastSeason,
    stats,
  }
}

export function toPlayerSetDTO(s: PlayerSet): PlayerSetDTO {
  return {
    id: s.id,
    key: s.key,
    name: s.name,
    category: s.category,
    order: s.order,
    description: s.description,
  }
}

export function toRuleProfileDTO(rp: RuleProfile): RuleProfileDTO {
  let bidTiers: BidTier[] = [{ upTo: 100, step: 10 }]
  try {
    const parsed = JSON.parse(rp.bidTiersJson) as BidTier[]
    if (Array.isArray(parsed) && parsed.length > 0) bidTiers = parsed
  } catch {
    // keep fallback
  }
  return {
    id: rp.id,
    name: rp.name,
    version: rp.version,
    format: rp.format as AuctionFormat,
    purse: rp.purse,
    minSquad: rp.minSquad,
    maxSquad: rp.maxSquad,
    maxOverseas: rp.maxOverseas,
    bidTiers,
    bidSeconds: rp.bidSeconds,
    extensionSeconds: rp.extensionSeconds,
    nominationSeconds: rp.nominationSeconds,
    allowSpectators: rp.allowSpectators,
    spectatorChat: rp.spectatorChat,
    enforceMinSquadReserve: rp.enforceMinSquadReserve,
    marqueeFirst: rp.marqueeFirst,
    retentionPolicy: (rp as any).retentionPolicy ?? 'NONE',
    maxRetentions: (rp as any).maxRetentions ?? 6,
    retentionReferenceSeason: (rp as any).retentionReferenceSeason ?? 2025,
  }
}
