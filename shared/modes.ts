/**
 * PaddleUp — Authoritative Auction Mode & Format Definitions.
 * Single source of truth for mode configurations, defaults, and mode-specific rules.
 * Imported by both the Next.js app and the Socket.IO auction engine.
 */

import type { AuctionFormat, BidTier, PlayerRole, RuleProfileDTO } from './types'
import { ALL_ROLES } from './types'

export interface AuctionModeDefinition {
  id: AuctionFormat
  name: string
  badge: string
  shortDescription: string
  detailedDescription: string
  specs: string[]
  defaultPurse: number // in lakh
  minSquad: number
  maxSquad: number
  maxOverseas: number
  defaultPoolSize: number
  bidTiers: BidTier[]
  bidSeconds: number
  extensionSeconds: number
  nominationSeconds: number
  allowSpectators: boolean
  spectatorChat: boolean
  enforceMinSquadReserve: boolean
  marqueeFirst: boolean
  retentionPolicy: 'NONE' | 'OPTIONAL' | 'PRESET'
}

export const AUCTION_MODES: Record<AuctionFormat, AuctionModeDefinition> = {
  MEGA: {
    id: 'MEGA',
    name: 'Mega Auction',
    badge: 'Full Draft',
    shortDescription: 'The full rebuild — clean-slate draft, full purse, all stars under the hammer.',
    detailedDescription:
      'Modeled after the marquee IPL Mega Auction. Every franchise starts with a clean slate and full purse. All marquee and star players enter the auction pool in tiered sets.',
    specs: ['₹90 Cr purse', 'Squads of 8–14 · max 6 overseas', '14s bids · 87-player pool'],
    defaultPurse: 9000, // ₹90 Cr
    minSquad: 8,
    maxSquad: 14,
    maxOverseas: 6,
    defaultPoolSize: 87,
    bidTiers: [
      { upTo: 100, step: 10 },
      { upTo: 300, step: 20 },
      { upTo: 99999, step: 50 },
    ],
    bidSeconds: 14,
    extensionSeconds: 8,
    nominationSeconds: 25,
    allowSpectators: true,
    spectatorChat: true,
    enforceMinSquadReserve: true,
    marqueeFirst: true,
    retentionPolicy: 'NONE', // Clean slate: all stars available in auction
  },
  MINI: {
    id: 'MINI',
    name: 'Mini Auction',
    badge: 'Sprint Draft',
    shortDescription: 'A sharp sprint — tighter purse, lean squads, rapid-fire bidding.',
    detailedDescription:
      'Fast-paced sprint format modeled after mid-season Mini & Mock auctions. Compact purses, streamlined squads, and quicker gavel clocks for fast multiplayer sessions.',
    specs: ['₹24 Cr purse', 'Squads of 6–8 · max 4 overseas', '12s bids · 40-player pool'],
    defaultPurse: 2400, // ₹24 Cr
    minSquad: 6,
    maxSquad: 8,
    maxOverseas: 4,
    defaultPoolSize: 40,
    bidTiers: [
      { upTo: 50, step: 5 },
      { upTo: 150, step: 10 },
      { upTo: 99999, step: 25 },
    ],
    bidSeconds: 12,
    extensionSeconds: 6,
    nominationSeconds: 20,
    allowSpectators: true,
    spectatorChat: true,
    enforceMinSquadReserve: true,
    marqueeFirst: false, // Balanced round-robin role distribution
    retentionPolicy: 'NONE',
  },
}

export const SUPPORTED_MODES: AuctionFormat[] = ['MEGA', 'MINI']

export function isValidMode(format: unknown): format is AuctionFormat {
  return typeof format === 'string' && (format === 'MEGA' || format === 'MINI')
}

export function getModeDefinition(format: AuctionFormat): AuctionModeDefinition {
  return AUCTION_MODES[format] ?? AUCTION_MODES.MEGA
}

export function getAllModes(): AuctionModeDefinition[] {
  return [AUCTION_MODES.MEGA, AUCTION_MODES.MINI]
}

/**
 * Validates whether the given rule configuration adheres to mode bounds.
 */
export function validateModeConfiguration(
  format: AuctionFormat,
  rules: {
    purse: number
    minSquad: number
    maxSquad: number
    maxOverseas: number
    bidSeconds: number
    extensionSeconds: number
  }
): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const def = getModeDefinition(format)

  if (rules.maxSquad < rules.minSquad) {
    errors.push('Max squad must be greater than or equal to min squad')
  }
  if (rules.maxOverseas > rules.maxSquad) {
    errors.push('Max overseas cannot exceed max squad size')
  }
  if (rules.extensionSeconds > rules.bidSeconds) {
    errors.push('Extension seconds cannot exceed base bid seconds')
  }
  if (rules.purse <= 0) {
    errors.push('Purse must be positive')
  }

  // Format-specific sanity checks
  if (format === 'MINI' && rules.purse > 15000) {
    errors.push('Mini auction purse cannot exceed ₹150 Cr')
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}

/**
 * Builds the player pool array tailored to the selected auction mode.
 * Strictly respects player auction eligibility, set ordering, and mode rules.
 */
export function buildModePoolIds(
  format: AuctionFormat,
  players: {
    id: string
    isMarquee: boolean
    role: string
    isAuctionEligible?: boolean
    set?: { order: number } | null
    playerSetOrder?: number
  }[],
  requestedPoolSize?: number,
  retainedPlayerIds?: string[] | Set<string>
): string[] {
  const def = getModeDefinition(format)
  const poolSize = requestedPoolSize ?? def.defaultPoolSize

  const retainedSet = retainedPlayerIds instanceof Set 
    ? retainedPlayerIds 
    : new Set(retainedPlayerIds || [])

  // 1. Enforce Auction Eligibility & Retention Exclusion:
  // Retained players and ineligible players are strictly barred from entering the auction pool
  const eligible = players.filter((p) => p.isAuctionEligible !== false && !retainedSet.has(p.id))

  if (poolSize >= eligible.length) {
    const base = [...eligible].sort((a, b) => {
      const orderA = a.set?.order ?? a.playerSetOrder ?? (a.isMarquee ? 1 : 10)
      const orderB = b.set?.order ?? b.playerSetOrder ?? (b.isMarquee ? 1 : 10)
      return orderA - orderB
    })
    return def.marqueeFirst
      ? [
          ...base.filter((p) => p.isMarquee).map((p) => p.id),
          ...base.filter((p) => !p.isMarquee).map((p) => p.id),
        ]
      : base.map((p) => p.id)
  }

  if (def.marqueeFirst) {
    // Mega Auction: Marquee players first, then set-ordered tiered distribution
    const marquee = eligible
      .filter((p) => p.isMarquee)
      .sort((a, b) => {
        const oA = a.set?.order ?? a.playerSetOrder ?? 1
        const oB = b.set?.order ?? b.playerSetOrder ?? 1
        return oA - oB
      })
    const marqueeTake = marquee.slice(0, Math.min(marquee.length, poolSize))
    const slots = poolSize - marqueeTake.length

    const rest = eligible
      .filter((p) => !p.isMarquee)
      .sort((a, b) => {
        const oA = a.set?.order ?? a.playerSetOrder ?? 10
        const oB = b.set?.order ?? b.playerSetOrder ?? 10
        return oA - oB || Math.random() - 0.5
      })

    const queues = ALL_ROLES.map((role) => rest.filter((p) => p.role === role))
    const picked: typeof eligible = []
    while (picked.length < slots) {
      const before = picked.length
      for (const q of queues) {
        if (q.length > 0 && picked.length < slots) {
          picked.push(q.shift()!)
        }
      }
      if (picked.length === before) break
    }
    return [...marqueeTake.map((p) => p.id), ...picked.map((p) => p.id)]
  } else {
    // Mini Auction: Balanced round-robin role distribution from eligible pool
    const shuffled = [...eligible].sort((a, b) => {
      const oA = a.set?.order ?? a.playerSetOrder ?? 10
      const oB = b.set?.order ?? b.playerSetOrder ?? 10
      return oA - oB || Math.random() - 0.5
    })
    const queues = ALL_ROLES.map((role) => shuffled.filter((p) => p.role === role))
    const picked: typeof eligible = []
    while (picked.length < poolSize) {
      const before = picked.length
      for (const q of queues) {
        if (q.length > 0 && picked.length < poolSize) {
          picked.push(q.shift()!)
        }
      }
      if (picked.length === before) break
    }
    return picked.map((p) => p.id)
  }
}
