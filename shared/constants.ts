/**
 * Dugout Arena — shared constants. Dependency-free.
 */

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const ROOM_CODE_LENGTH = 6
export const ENGINE_PORT = 3003

export const SESSION_COOKIE = 'pu_sid'
export const ADMIN_COOKIE = 'pu_admin'
export const SESSION_TTL_DAYS = 30
export const SOCKET_TICKET_TTL_MS = 10 * 60 * 1000

/** All money values are integers in lakh (₹1 L = 100000 INR). 100 lakh = 1 crore. */
export const LAKH = 1
export const CRORE_IN_LAKH = 100

// ── Guard rails for room configuration (server-enforced via zod) ─────────────

export const ROOM_NAME_MIN = 3
export const ROOM_NAME_MAX = 40
export const PURSE_MIN = 600
export const PURSE_MAX = 20000
export const SQUAD_MIN = 4
export const SQUAD_MAX = 20
export const OVERSEAS_MIN = 2
export const OVERSEAS_MAX = 12
export const POOL_MIN = 16
export const POOL_MAX = 350
export const FRANCHISE_MIN = 2
export const FRANCHISE_MAX = 10
export const BID_SECONDS_MIN = 8
export const BID_SECONDS_MAX = 45
export const EXTENSION_SECONDS_MIN = 4
export const EXTENSION_SECONDS_MAX = 20
export const NOMINATION_SECONDS_MIN = 10
export const NOMINATION_SECONDS_MAX = 60

export const DISPLAY_NAME_MIN = 2
export const DISPLAY_NAME_MAX = 24
export const CHAT_LEN_MAX = 240
export const REPORT_REASON_MAX = 400

export const TOTAL_PLAYERS_IN_CATALOG = 462 // Set by IPL master database (2008–2025)

// ── Guest name generator parts ───────────────────────────────────────────────

export const GUEST_NAME_ADJECTIVES = [
  'Crafty', 'Silent', 'Golden', 'Dashing', 'Wily', 'Bold', 'Rapid', 'Steady',
  'Fearless', 'Lucky', 'Sharpened', 'Midnight', 'Sizzling', 'Gallant', 'Keen', 'Valiant',
]

export const GUEST_NAME_NOUNS = [
  'Spinner', 'Opener', 'Finisher', 'Keeper', 'Pacer', 'Slogger', 'Anchor', 'Fielder',
  'Captain', 'Drifter', 'Googly', 'Yorker', 'Cover', 'Midnight', 'Paddle', 'Gavel',
]

// ── Rate limits ──────────────────────────────────────────────────────────────

export const RATE_LIMITS = {
  bidPerSecond: 4,
  bidWindowMs: 2_000,
  chatPerWindow: 5,
  chatWindowMs: 10_000,
  roomCreatePerHour: 6,
  joinPerMinute: 12,
  reportPerHour: 5,
  authPerMinute: 10,
} as const

// ── Timeline / audit event types (RoomEvent.type) ────────────────────────────

export const ROOM_EVENTS = {
  ROOM_CREATED: 'ROOM_CREATED',
  PARTICIPANT_JOINED: 'PARTICIPANT_JOINED',
  PARTICIPANT_LEFT: 'PARTICIPANT_LEFT',
  PARTICIPANT_KICKED: 'PARTICIPANT_KICKED',
  PARTICIPANT_READY_CHANGED: 'PARTICIPANT_READY_CHANGED',
  TEAM_SELECTED: 'TEAM_SELECTED',
  TEAM_RELEASED: 'TEAM_RELEASED',
  AUCTION_STARTED: 'AUCTION_STARTED',
  PLAYER_SELECTED: 'PLAYER_SELECTED',
  PLAYER_PRESENTED: 'PLAYER_PRESENTED',
  SET_COMPLETED: 'SET_COMPLETED',
  SET_CHANGED: 'SET_CHANGED',
  LOT_NOMINATED: 'LOT_NOMINATED',
  LOT_SOLD: 'LOT_SOLD',
  LOT_UNSOLD: 'LOT_UNSOLD',
  BID_PLACED: 'BID_PLACED',
  AUCTION_PAUSED: 'AUCTION_PAUSED',
  AUCTION_RESUMED: 'AUCTION_RESUMED',
  AUCTION_COMPLETED: 'AUCTION_COMPLETED',
  ROOM_CLOSED: 'ROOM_CLOSED',
  RULES_UPDATED: 'RULES_UPDATED',
  ROOM_REPORTED: 'ROOM_REPORTED',
} as const

export type RoomEventType = (typeof ROOM_EVENTS)[keyof typeof ROOM_EVENTS]
