/**
 * Dugout Arena — pure rule-engine helpers shared by the authoritative engine and the UI.
 * All money values are integers in lakh. No side effects; no dependencies
 * beyond shared/types.
 */

import type { BidTier, PlayerRole, RuleProfileDTO, TeamStateDTO } from './types'

// ── Money formatting ─────────────────────────────────────────────────────────

/** 250 → "₹2.5 Cr", 50 → "₹50 L", 0 → "₹0" */
export function formatPrice(lakh: number): string {
  if (lakh >= 100) {
    const cr = lakh / 100
    const s = Number.isInteger(cr) ? cr.toString() : cr.toFixed(1)
    return `₹${s} Cr`
  }
  if (lakh === 0) return '₹0'
  return `₹${lakh} L`
}

/** Compact, no rupee symbol: 250 → "2.5 Cr", 50 → "50 L" */
export function formatPriceCompact(lakh: number): string {
  if (lakh >= 100) {
    const cr = lakh / 100
    const s = Number.isInteger(cr) ? cr.toString() : cr.toFixed(1)
    return `${s} Cr`
  }
  return `${lakh} L`
}

// ── Roles ────────────────────────────────────────────────────────────────────

export function roleLabel(role: PlayerRole): string {
  switch (role) {
    case 'BATTER':
      return 'Batter'
    case 'BOWLER':
      return 'Bowler'
    case 'ALL_ROUNDER':
      return 'All-Rounder'
    case 'WICKETKEEPER':
      return 'Wicket-Keeper'
  }
}

export function roleShortLabel(role: PlayerRole): string {
  switch (role) {
    case 'BATTER':
      return 'BAT'
    case 'BOWLER':
      return 'BOWL'
    case 'ALL_ROUNDER':
      return 'AR'
    case 'WICKETKEEPER':
      return 'WK'
  }
}

// ── Bidding math ─────────────────────────────────────────────────────────────

/** The minimum legal next bid given the current price (or base price when no bids). */
export function nextBidAmount(basePrice: number, currentBidAmount: number | null, tiers: BidTier[]): number {
  const current = currentBidAmount ?? 0
  if (current === 0) return basePrice
  for (const tier of tiers) {
    if (current < tier.upTo) return current + tier.step
  }
  // Fallback: last tier's step
  const lastStep = tiers.length > 0 ? tiers[tiers.length - 1].step : 10
  return current + lastStep
}

/**
 * Minimum purse a team must retain after buying a player so it can still fill
 * its minimum squad with the cheapest remaining players. Returns 0 when the
 * squad is already at/above the minimum.
 */
export function minSquadReserve(
  rule: Pick<RuleProfileDTO, 'minSquad' | 'enforceMinSquadReserve'>,
  squadCount: number,
  cheapestRemainingBasePrice: number
): number {
  if (!rule.enforceMinSquadReserve) return 0
  const slotsStillNeeded = Math.max(0, rule.minSquad - squadCount)
  if (slotsStillNeeded <= 1) return 0 // the current purchase itself fills one slot
  return (slotsStillNeeded - 1) * cheapestRemainingBasePrice
}

/**
 * Verifies whether an amount is on the legal bid ladder starting from the current price
 * (or from base price if no bids have been placed).
 * Rejects arbitrary, off-ladder amounts (e.g. ₹113 L when step is ₹10 L or ₹20 L),
 * non-integers, and negative amounts.
 */
export function isValidBidLadderAmount(
  basePrice: number,
  currentBidAmount: number | null,
  amount: number,
  tiers: BidTier[]
): boolean {
  if (!Number.isInteger(amount) || amount <= 0) return false

  let cursor = currentBidAmount ?? 0
  if (cursor === 0) {
    if (amount < basePrice) return false
    if (amount === basePrice) return true
    cursor = basePrice
  } else {
    if (amount <= cursor) return false
  }

  // Step up through tiers to see if amount lands exactly on a legal ladder rung
  let steps = 0
  while (cursor < amount && steps < 200) {
    steps++
    let step = 10
    for (const tier of tiers) {
      if (cursor < tier.upTo) {
        step = tier.step
        break
      }
    }
    if (tiers.length > 0 && cursor >= tiers[tiers.length - 1].upTo) {
      step = tiers[tiers.length - 1].step
    }
    cursor += step
    if (cursor === amount) return true
  }

  return false
}

/**
 * The single source of truth for "can this team legally place this bid?"
 * The engine calls this with authoritative data; the UI mirrors it to
 * enable/disable controls. Returns null when allowed, or a rejection code.
 */
export function checkBidLegality(args: {
  rule: RuleProfileDTO
  team: TeamStateDTO
  basePrice: number
  currentBidAmount: number | null
  currentHighFranchiseId: string | null
  playerIsOverseas: boolean
  amount: number
  cheapestRemainingBasePrice: number
}): string | null {
  const { rule, team, basePrice, currentBidAmount, currentHighFranchiseId, playerIsOverseas, amount, cheapestRemainingBasePrice } = args

  // Numeric integrity
  if (!Number.isInteger(amount) || amount <= 0) return 'INVALID_AMOUNT'

  // Cannot bid below base price on first bid
  if ((currentBidAmount === null || currentBidAmount === 0) && amount < basePrice) {
    return 'BELOW_BASE_PRICE'
  }

  // Squad space
  if (team.squad.length >= rule.maxSquad) return 'SQUAD_FULL'

  // Overseas cap
  if (playerIsOverseas && team.overseasCount >= rule.maxOverseas) return 'OVERSEAS_CAP'

  // Can't outbid yourself
  if (currentHighFranchiseId === team.franchiseId) return 'OWN_BID'

  // Minimum valid amount
  const minNext = nextBidAmount(basePrice, currentBidAmount, rule.bidTiers)
  if (amount < minNext) return 'TOO_LOW'

  // Increment schedule validity
  if (!isValidBidLadderAmount(basePrice, currentBidAmount, amount, rule.bidTiers)) {
    return 'INVALID_INCREMENT'
  }

  // Purse + min-squad reserve
  if (amount > team.purseRemaining) return 'PURSE'
  const reserve = minSquadReserve(rule, team.squad.length, cheapestRemainingBasePrice)
  if (team.purseRemaining - amount < reserve) return 'RESERVE'

  return null
}

// ── Bid tier validation helper ───────────────────────────────────────────────

export function tiersAreValid(tiers: BidTier[]): boolean {
  if (tiers.length === 0) return false
  let lastUpTo = 0
  for (const t of tiers) {
    if (!Number.isInteger(t.upTo) || !Number.isInteger(t.step)) return false
    if (t.upTo <= lastUpTo) return false
    if (t.step < 1 || t.step > 500) return false
    lastUpTo = t.upTo
  }
  return true
}

// ── Squad composition helpers (used by results + team panels) ────────────────

export function squadRoleCounts(roles: PlayerRole[]): Record<PlayerRole, number> {
  const counts: Record<PlayerRole, number> = {
    BATTER: 0,
    BOWLER: 0,
    ALL_ROUNDER: 0,
    WICKETKEEPER: 0,
  }
  for (const r of roles) counts[r]++
  return counts
}
