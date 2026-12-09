/**
 * Dugout Arena — shared type contract between the Next.js app and the auction engine.
 * This file is imported by BOTH the frontend (via @shared/*) and the
 * mini-services/auction-engine (via relative path). Keep it dependency-free.
 */

// ── Core domain unions (stored as plain strings in SQLite) ──────────────────

export type PlayerRole = 'BATTER' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKETKEEPER'
export type RoomStatus = 'LOBBY' | 'LIVE' | 'PAUSED' | 'COMPLETED' | 'CLOSED'
export type AuctionFormat = 'MEGA' | 'MINI'
export type ParticipantRole = 'HOST' | 'PLAYER' | 'SPECTATOR'
export type LotStatus = 'LIVE' | 'SOLD' | 'UNSOLD'
export type AuctionPhase =
  | 'INITIALIZING'
  | 'READY'
  | 'PLAYER_SELECTION'
  | 'PLAYER_PRESENTED'
  | 'BIDDING'
  | 'BIDDING_ACTIVE'
  | 'SOLD'
  | 'UNSOLD'
  | 'SOLD_FLASH'
  | 'UNSOLD_FLASH'
  | 'NEXT_PLAYER'
  | 'AUCTION_PAUSED'
  | 'COMPLETED'
  | 'NOMINATION'
export type EventSeverity = 'info' | 'success' | 'warn' | 'error'

export const ALL_ROLES: PlayerRole[] = ['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKETKEEPER']

// ── DTOs ─────────────────────────────────────────────────────────────────────

export interface PlayerStatsDTO {
  matches: number
  /** Batter / WK / AR */
  runs?: number
  battingAverage?: number
  strikeRate?: number
  highestScore?: number
  centuries?: number
  fifties?: number
  /** Bowler / AR */
  wickets?: number
  economy?: number
  bowlingAverage?: number
  bestBowling?: string
  /** WK / Field */
  catches?: number
  dismissals?: number
}

export interface PlayerSeasonDTO {
  season: number
  franchiseKey: string
  matches: number
  runs: number
  battingAverage?: number | null
  strikeRate?: number | null
  highestScore?: number | null
  centuries?: number
  fifties?: number
  wickets: number
  bowlingAverage?: number | null
  economy?: number | null
  bestBowling?: string | null
  catches?: number
}

export interface PlayerFranchiseHistoryDTO {
  franchiseKey: string
  seasons: number[]
}

export interface PlayerSetDTO {
  id: string
  key: string
  name: string
  category: string
  order: number
  description?: string | null
}

export interface PlayerDTO {
  id: string
  key: string
  name: string
  shortName?: string | null
  role: PlayerRole
  secondaryRole?: string | null
  nationality: string
  isOverseas: boolean
  isCapped?: boolean
  battingStyle: string
  bowlingStyle: string
  basePrice: number // integer, in lakh
  rating: number // 40–98
  isMarquee: boolean
  isAuctionEligible?: boolean
  applicableModes?: AuctionFormat[]
  playerSetId?: string | null
  playerSetKey?: string | null
  debutSeason?: number | null
  lastSeason?: number | null
  historicalFranchises?: string[]
  stats: PlayerStatsDTO | null
  seasons?: PlayerSeasonDTO[]
  franchiseHistories?: PlayerFranchiseHistoryDTO[]
}

export interface FranchiseDTO {
  id: string
  key: string
  name: string
  city: string
  shortName: string // 3-letter code, e.g. "INV"
  primaryColor: string
  secondaryColor: string
  order: number
}

export interface BidTier {
  /** Step applies while current price is below this value (in lakh). */
  upTo: number
  step: number
}

export interface RuleProfileDTO {
  id: string
  name: string
  version: number
  format: AuctionFormat
  purse: number
  minSquad: number
  maxSquad: number
  maxOverseas: number
  bidTiers: BidTier[]
  bidSeconds: number
  extensionSeconds: number
  nominationSeconds: number
  allowSpectators: boolean
  spectatorChat: boolean
  enforceMinSquadReserve: boolean
  marqueeFirst: boolean
  retentionPolicy?: 'NONE' | 'OPTIONAL' | 'PRESET'
  maxRetentions?: number
  retentionReferenceSeason?: number
}

export type UpdateRulesInput = Omit<RuleProfileDTO, 'id' | 'name' | 'version' | 'format'>

export interface RetentionRecordDTO {
  id: string
  roomId: string
  franchiseId: string
  playerId: string
  playerName?: string
  playerRole?: PlayerRole
  isOverseas?: boolean
  retentionOrder: number
  price: number // in lakh
  isUncapped: boolean
  isFinalized: boolean
  season: number
  provenance: 'OFFICIAL_PRESET' | 'CUSTOM' | 'HOST_CONFIGURED'
}

export interface FranchiseRetentionSummaryDTO {
  franchiseId: string
  franchiseName: string
  shortName: string
  retainedPlayers: RetentionRecordDTO[]
  totalDeduction: number
  remainingPurse: number
  isFinalized: boolean
}

export interface ParticipantDTO {
  id: string
  displayName: string
  role: ParticipantRole
  franchiseId: string | null
  isActive: boolean
  isReady?: boolean
}

export interface LotDTO {
  id: string
  seq: number
  playerId: string
  status: LotStatus
  soldToFranchiseId: string | null
  soldPrice: number | null
}

export interface SquadEntryDTO {
  id: string
  playerId: string
  lotId?: string | null
  price: number
  acquisitionType?: 'AUCTION' | 'RETAINED'
  playerName?: string
  role?: PlayerRole
  nationality?: string
  isOverseas?: boolean
  isCapped?: boolean
}

export interface FranchiseValidationReportDTO {
  franchiseId: string
  franchiseName: string
  finalSquadSize: number
  minSquadRequired: number
  maxSquadAllowed: number
  minSquadSatisfied: boolean
  maxSquadRespected: boolean
  isComplete: boolean
  remainingPurse: number
  initialPurse: number
  retentionExpenditure: number
  auctionExpenditure: number
  totalExpenditure: number
  retainedPlayerCount: number
  auctionPurchasedPlayerCount: number
  overseasPlayerCount: number
  maxOverseasAllowed: number
  overseasLimitRespected: boolean
  roleDistribution: Record<PlayerRole, number>
}

export interface FranchiseStandingDTO {
  franchise: FranchiseDTO
  squadSize: number
  minSquadRequired: number
  maxSquadAllowed: number
  minSquadSatisfied: boolean
  maxSquadRespected: boolean
  retainedCount: number
  auctionCount: number
  initialPurse: number
  retentionSpent: number
  auctionSpent: number
  totalSpent: number
  remainingPurse: number
  overseasCount: number
  maxOverseasAllowed: number
  overseasLimitRespected: boolean
  indianCount: number
  roleCounts: Record<PlayerRole, number>
  highestPurchase?: {
    playerName: string
    price: number
    role: PlayerRole
  } | null
  averageAuctionPrice: number
}

export interface AuctionSummaryAnalyticsDTO {
  totalFranchises: number
  totalPoolPlayers: number
  totalSold: number
  totalUnsold: number
  totalRetained: number
  totalAuctionExpenditure: number
  totalRetentionExpenditure: number
  totalCommittedExpenditure: number
  averageWinningBid: number
  highestWinningBid: {
    playerName: string
    price: number
    role: PlayerRole
    franchiseName: string
  } | null
  lowestWinningBid: {
    playerName: string
    price: number
    role: PlayerRole
    franchiseName: string
  } | null
  overseasSold: number
  indianSold: number
  roleSales: Record<PlayerRole, { count: number; spend: number }>
  setSales?: Array<{
    setId: string
    setName: string
    order: number
    soldCount: number
    totalSpend: number
  }>
}

export interface PlayerAuctionOutcomeDTO {
  playerId: string
  playerName: string
  role: PlayerRole
  nationality: string
  isOverseas: boolean
  isCapped: boolean
  status: 'SOLD' | 'UNSOLD' | 'RETAINED'
  franchise?: FranchiseDTO | null
  price?: number | null
  basePrice: number
  acquisitionType?: 'AUCTION' | 'RETAINED' | null
  seq?: number | null
}

export interface TeamStateDTO {
  franchiseId: string
  initialPurse?: number
  retentionSpent?: number
  auctionSpent?: number
  spent: number
  purseRemaining: number
  squad: SquadEntryDTO[]
  squadSize?: number
  maxSquad?: number
  minSquad?: number
  slotsRemaining?: number
  overseasCount: number
  maxOverseas?: number
  overseasSlotsRemaining?: number
  roleCounts?: Record<PlayerRole, number>
  /** Engine hints whether this team can still take part (space + money). */
  canCompete: boolean
}

export interface ChatMessageDTO {
  id: string
  participantId: string
  participantName: string
  participantRole: ParticipantRole
  franchiseId: string | null
  text: string
  at: number // epoch ms
}

export interface RoomEventDTO {
  id: string
  type: string
  at: number
  payloadJson: string
}

export interface CurrentBidDTO {
  amount: number
  franchiseId: string
  participantId: string
}

export interface RuntimeDTO {
  roomStatus: RoomStatus
  phase: AuctionPhase | null
  lot: LotDTO | null
  player: PlayerDTO | null
  currentBid: CurrentBidDTO | null
  /** Minimum valid next bid (null when bidding is not possible). */
  nextBidAmount: number | null
  /** Epoch ms — authoritative deadline for the current phase (nomination or bid). */
  deadlineAt: number | null
  /** Participant whose turn it is to nominate (NOMINATION phase). */
  nominatorParticipantId: string | null
  /** Flash banner (SOLD/UNSOLD) display window end, epoch ms. */
  flashUntil: number | null
  /** Last lot result, used for the flash banner. */
  lastSoldToFranchiseId: string | null
  lastSoldPrice: number | null
  /** Sequential player-set tracking (Phase 09) */
  activeSet?: PlayerSetDTO | null
  activeSetOrder?: number | null
  completedSetIds?: string[]
  remainingInActiveSet?: number
  totalSets?: number
}

export interface RoomSummaryDTO {
  code: string
  name: string
  status: RoomStatus
  format: AuctionFormat
  isPublic: boolean
  hostName: string
  participantCount: number
  teamCount: number
  maxTeams: number
  purse: number
  poolSize: number
  createdAt: number
  startedAt: number | null
}

export interface RoomSnapshotDTO {
  serverTime: number
  room: {
    code: string
    name: string
    status: RoomStatus
    format: AuctionFormat
    isPublic: boolean
    hostParticipantId: string
    ruleProfile: RuleProfileDTO
    createdAt: number
    startedAt: number | null
  }
  participants: ParticipantDTO[]
  franchises: FranchiseDTO[]
  runtime: RuntimeDTO | null
  teams: TeamStateDTO[]
  lots: LotDTO[]
  retentions?: RetentionRecordDTO[]
  /** Players still available to be nominated (subset of poolPlayers). */
  remainingPlayerIds: string[]
  /** The full player pool fixed when the auction started. */
  poolPlayers: PlayerDTO[]
  myParticipantId: string | null
  myFranchiseId: string | null
  chat: ChatMessageDTO[]
  recentEvents: RoomEventDTO[]
  /**
   * Live spectator presence — who is connected RIGHT NOW (runtime-only,
   * never persisted). Spectators who joined the room as SPECTATOR, deduped
   * by participant (two tabs of the same person count once).
   */
  presence: PresenceDTO
  /**
   * Bid ladder for the lot under the hammer, oldest first (empty when no lot
   * is live or nobody has bid yet). Cleared when the next lot is created.
   */
  bids: LotBidDTO[]
}

// ── Live presence & bid ladder ───────────────────────────────────────────────

export interface WatchingSpectatorDTO {
  /** Participant id of the joined spectator. */
  id: string
  /** Display name shown in the "watching now" list. */
  name: string
}

/** A connected HOST or PLAYER participant — used for live dots at the table. */
export interface OnlineParticipantDTO {
  /** Participant id. */
  id: string
  /** Display name. */
  name: string
  /** HOST or PLAYER (spectators are listed in `watching` instead). */
  role: ParticipantRole
  /** Franchise the participant has claimed, if any. */
  franchiseId: string | null
}

export interface PresenceDTO {
  watching: WatchingSpectatorDTO[]
  /** Connected hosts + players (at-the-table presence). */
  online: OnlineParticipantDTO[]
}

/** One rung on the bid ladder of the lot under the hammer. */
export interface LotBidDTO {
  lotId: string
  /** 1-based position within the lot (escalation order). */
  seq: number
  amount: number // integer lakh
  franchiseId: string
  participantId: string
}

// ── Socket.IO event contract ─────────────────────────────────────────────────

export interface Ack {
  ok: boolean
  error?: { code: string; message: string }
}

export interface BidAck extends Ack {
  accepted?: boolean
  duplicate?: boolean
}

export interface ClientToServerEvents {
  'room:hello': (p: { code: string }, ack: (r: Ack) => void) => void
  'room:join_request': (p: { code: string; as: 'player' | 'spectator' }, ack: (r: Ack) => void) => void
  'room:leave_room': (p: Record<string, never>, ack: (r: Ack) => void) => void
  'participant:toggle_ready': (p: Record<string, never>, ack: (r: Ack) => void) => void
  'team:select': (p: { franchiseId: string }, ack: (r: Ack) => void) => void
  'team:release': (p: Record<string, never>, ack: (r: Ack) => void) => void
  'host:start': (p: Record<string, never>, ack: (r: Ack) => void) => void
  'host:pause': (p: Record<string, never>, ack: (r: Ack) => void) => void
  'host:resume': (p: Record<string, never>, ack: (r: Ack) => void) => void
  'host:skip_lot': (p: Record<string, never>, ack: (r: Ack) => void) => void
  'host:kick': (p: { participantId: string }, ack: (r: Ack) => void) => void
  'host:update_rules': (p: { rules: UpdateRulesInput }, ack: (r: Ack) => void) => void
  'host:close_room': (p: { reason?: string }, ack: (r: Ack) => void) => void
  'lot:nominate': (p: { playerId: string }, ack: (r: Ack) => void) => void
  'bid:place': (
    p: { lotId: string; amount: number; idempotencyKey: string },
    ack: (r: BidAck) => void
  ) => void
  'chat:send': (p: { text: string }, ack: (r: Ack) => void) => void
  'retention:set': (
    p: {
      franchiseId: string
      playerSubmissions: Array<{ playerId: string; price?: number; isUncapped?: boolean }>
    },
    ack: (r: Ack) => void
  ) => void
  'retention:finalize': (p: Record<string, never>, ack: (r: Ack) => void) => void
  'retention:apply_preset': (p: Record<string, never>, ack: (r: Ack) => void) => void
}

export interface ServerToClientEvents {
  /** Full authoritative snapshot — on hello / reconnect / big transitions. */
  'room:state': (s: RoomSnapshotDTO) => void
  'room:joined': (p: { myParticipantId: string; myFranchiseId: string | null; participants: ParticipantDTO[] }) => void
  'room:participants': (p: { participants: ParticipantDTO[] }) => void
  'teams:state': (p: { teams: TeamStateDTO[] }) => void
  'runtime:update': (p: { runtime: RuntimeDTO; serverTime: number; remainingPlayerIds: string[] }) => void
  'bid:new': (p: {
    lotId: string
    amount: number
    franchiseId: string
    participantId: string
    deadlineAt: number
    nextBidAmount: number
  }) => void
  'lot:sold': (p: { lot: LotDTO; teams: TeamStateDTO[]; runtime: RuntimeDTO; serverTime: number }) => void
  'lot:unsold': (p: { lot: LotDTO; runtime: RuntimeDTO; serverTime: number }) => void
  'chat:new': (m: ChatMessageDTO) => void
  'room:closed': (p: { reason: string }) => void
  'room:error': (p: { code: string; message: string }) => void
  /** Live spectator presence changed (a watcher connected or fully disconnected). */
  'room:presence': (p: PresenceDTO) => void
}

// ── API shapes ───────────────────────────────────────────────────────────────

export interface IdentityDTO {
  sessionId: string
  displayName: string
  isGuest: boolean
  email: string | null
}

export interface ApiOk<T> {
  ok: true
  data: T
}

export interface ApiErr {
  ok: false
  error: { code: string; message: string }
}

export type ApiResult<T> = ApiOk<T> | ApiErr
