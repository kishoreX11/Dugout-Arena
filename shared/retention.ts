/**
 * CricArena — Centralized Player Retention Architecture & Historical Dataset.
 * Single source of truth for retention rules, deduction schedules, validation,
 * and the verified IPL 2025 historical retention dataset (as of 31 Oct 2024).
 */

export type RetentionPolicyType = 'NONE' | 'OPTIONAL' | 'PRESET'
export type RetentionProvenance = 'OFFICIAL_PRESET' | 'CUSTOM' | 'HOST_CONFIGURED'

export interface HistoricalRetentionEntry {
  playerKey: string
  playerName: string
  order: number
  price: number // in Lakh (e.g. 1800 = ₹18 Cr)
  isUncapped: boolean
  notes?: string
}

export interface HistoricalTeamRetention {
  franchiseKey: string // CSK, MI, etc.
  officialTotalDeduction: number // in Lakh
  officialRemainingPurse: number // in Lakh (from ₹120 Cr official purse)
  retentions: HistoricalRetentionEntry[]
}

/**
 * Official BCCI IPL 2025 Mega Auction retention schedule slabs (in Lakhs).
 * Slabs for capped players: [18 Cr, 14 Cr, 11 Cr, 18 Cr, 14 Cr]
 * Uncapped players: 4 Cr each (max 2 uncapped).
 */
export const OFFICIAL_RETENTION_SLABS = {
  capped: [1800, 1400, 1100, 1800, 1400],
  uncapped: 400,
  maxTotal: 6,
  maxCapped: 5,
  maxUncapped: 2,
  officialReferencePurse: 12000, // ₹120 Cr
} as const

/**
 * Verified Official IPL 2025 Retention Dataset.
 * Cutoff: 31 October 2024 / strictly 2008–2025 coverage.
 * Verified across official BCCI / IPL franchise releases.
 */
export const VERIFIED_IPL_2025_RETENTIONS: Record<string, HistoricalTeamRetention> = {
  CSK: {
    franchiseKey: 'CSK',
    officialTotalDeduction: 6500,
    officialRemainingPurse: 5500,
    retentions: [
      { playerKey: 'ruturaj-gaikwad', playerName: 'Ruturaj Gaikwad', order: 1, price: 1800, isUncapped: false },
      { playerKey: 'ravindra-jadeja', playerName: 'Ravindra Jadeja', order: 2, price: 1800, isUncapped: false },
      { playerKey: 'matheesha-pathirana', playerName: 'Matheesha Pathirana', order: 3, price: 1300, isUncapped: false },
      { playerKey: 'shivam-dube', playerName: 'Shivam Dube', order: 4, price: 1200, isUncapped: false },
      { playerKey: 'ms-dhoni', playerName: 'MS Dhoni', order: 5, price: 400, isUncapped: true, notes: 'Uncapped player rule' },
    ],
  },
  MI: {
    franchiseKey: 'MI',
    officialTotalDeduction: 7500,
    officialRemainingPurse: 4500,
    retentions: [
      { playerKey: 'jasprit-bumrah', playerName: 'Jasprit Bumrah', order: 1, price: 1800, isUncapped: false },
      { playerKey: 'suryakumar-yadav', playerName: 'Suryakumar Yadav', order: 2, price: 1635, isUncapped: false },
      { playerKey: 'hardik-pandya', playerName: 'Hardik Pandya', order: 3, price: 1635, isUncapped: false },
      { playerKey: 'rohit-sharma', playerName: 'Rohit Sharma', order: 4, price: 1630, isUncapped: false },
      { playerKey: 'tilak-varma', playerName: 'Tilak Varma', order: 5, price: 800, isUncapped: false },
    ],
  },
  RCB: {
    franchiseKey: 'RCB',
    officialTotalDeduction: 3700,
    officialRemainingPurse: 8300,
    retentions: [
      { playerKey: 'virat-kohli', playerName: 'Virat Kohli', order: 1, price: 2100, isUncapped: false },
      { playerKey: 'rajat-patidar', playerName: 'Rajat Patidar', order: 2, price: 1100, isUncapped: false },
      { playerKey: 'yash-dayal', playerName: 'Yash Dayal', order: 3, price: 500, isUncapped: true, notes: 'Uncapped player' },
    ],
  },
  KKR: {
    franchiseKey: 'KKR',
    officialTotalDeduction: 6900,
    officialRemainingPurse: 5100,
    retentions: [
      { playerKey: 'rinku-singh', playerName: 'Rinku Singh', order: 1, price: 1300, isUncapped: false },
      { playerKey: 'varun-chakaravarthy', playerName: 'Varun Chakaravarthy', order: 2, price: 1200, isUncapped: false },
      { playerKey: 'sunil-narine', playerName: 'Sunil Narine', order: 3, price: 1200, isUncapped: false },
      { playerKey: 'andre-russell', playerName: 'Andre Russell', order: 4, price: 1200, isUncapped: false },
      { playerKey: 'harshit-rana', playerName: 'Harshit Rana', order: 5, price: 400, isUncapped: true },
      { playerKey: 'ramandeep-singh', playerName: 'Ramandeep Singh', order: 6, price: 400, isUncapped: true },
    ],
  },
  RR: {
    franchiseKey: 'RR',
    officialTotalDeduction: 7900,
    officialRemainingPurse: 4100,
    retentions: [
      { playerKey: 'sanju-samson', playerName: 'Sanju Samson', order: 1, price: 1800, isUncapped: false },
      { playerKey: 'yashasvi-jaiswal', playerName: 'Yashasvi Jaiswal', order: 2, price: 1800, isUncapped: false },
      { playerKey: 'riyan-parag', playerName: 'Riyan Parag', order: 3, price: 1400, isUncapped: false },
      { playerKey: 'dhruv-jurel', playerName: 'Dhruv Jurel', order: 4, price: 1400, isUncapped: false },
      { playerKey: 'shimron-hetmyer', playerName: 'Shimron Hetmyer', order: 5, price: 1100, isUncapped: false },
      { playerKey: 'sandeep-sharma', playerName: 'Sandeep Sharma', order: 6, price: 400, isUncapped: true, notes: 'Uncapped player rule' },
    ],
  },
  SRH: {
    franchiseKey: 'SRH',
    officialTotalDeduction: 7500,
    officialRemainingPurse: 4500,
    retentions: [
      { playerKey: 'heinrich-klaasen', playerName: 'Heinrich Klaasen', order: 1, price: 2300, isUncapped: false },
      { playerKey: 'pat-cummins', playerName: 'Pat Cummins', order: 2, price: 1800, isUncapped: false },
      { playerKey: 'abhishek-sharma', playerName: 'Abhishek Sharma', order: 3, price: 1400, isUncapped: false },
      { playerKey: 'travis-head', playerName: 'Travis Head', order: 4, price: 1400, isUncapped: false },
      { playerKey: 'nitish-kumar-reddy', playerName: 'Nitish Kumar Reddy', order: 5, price: 600, isUncapped: false },
    ],
  },
  DC: {
    franchiseKey: 'DC',
    officialTotalDeduction: 4700,
    officialRemainingPurse: 7300,
    retentions: [
      { playerKey: 'axar-patel', playerName: 'Axar Patel', order: 1, price: 1650, isUncapped: false },
      { playerKey: 'kuldeep-yadav', playerName: 'Kuldeep Yadav', order: 2, price: 1325, isUncapped: false },
      { playerKey: 'tristan-stubbs', playerName: 'Tristan Stubbs', order: 3, price: 1000, isUncapped: false },
      { playerKey: 'abishek-porel', playerName: 'Abishek Porel', order: 4, price: 400, isUncapped: true },
    ],
  },
  PBKS: {
    franchiseKey: 'PBKS',
    officialTotalDeduction: 950,
    officialRemainingPurse: 11050,
    retentions: [
      { playerKey: 'shashank-singh', playerName: 'Shashank Singh', order: 1, price: 550, isUncapped: true },
      { playerKey: 'prabhsimran-singh', playerName: 'Prabhsimran Singh', order: 2, price: 400, isUncapped: true },
    ],
  },
  GT: {
    franchiseKey: 'GT',
    officialTotalDeduction: 5100,
    officialRemainingPurse: 6900,
    retentions: [
      { playerKey: 'rashid-khan', playerName: 'Rashid Khan', order: 1, price: 1800, isUncapped: false },
      { playerKey: 'shubman-gill', playerName: 'Shubman Gill', order: 2, price: 1650, isUncapped: false },
      { playerKey: 'sai-sudharsan', playerName: 'Sai Sudharsan', order: 3, price: 850, isUncapped: false },
      { playerKey: 'rahul-tewatia', playerName: 'Rahul Tewatia', order: 4, price: 400, isUncapped: true },
      { playerKey: 'shahrukh-khan', playerName: 'Shahrukh Khan', order: 5, price: 400, isUncapped: true },
    ],
  },
  LSG: {
    franchiseKey: 'LSG',
    officialTotalDeduction: 5100,
    officialRemainingPurse: 6900,
    retentions: [
      { playerKey: 'nicholas-pooran', playerName: 'Nicholas Pooran', order: 1, price: 2100, isUncapped: false },
      { playerKey: 'ravi-bishnoi', playerName: 'Ravi Bishnoi', order: 2, price: 1100, isUncapped: false },
      { playerKey: 'mayank-yadav', playerName: 'Mayank Yadav', order: 3, price: 1100, isUncapped: false },
      { playerKey: 'mohsin-khan', playerName: 'Mohsin Khan', order: 4, price: 400, isUncapped: true },
      { playerKey: 'ayush-badoni', playerName: 'Ayush Badoni', order: 5, price: 400, isUncapped: true },
    ],
  },
}

/**
 * Calculates standard official retention slab price for a retained player.
 */
export function getOfficialRetentionSlabPrice(cappedIndex: number, isUncapped: boolean): number {
  if (isUncapped) return OFFICIAL_RETENTION_SLABS.uncapped
  const slabs = OFFICIAL_RETENTION_SLABS.capped
  return slabs[Math.min(cappedIndex, slabs.length - 1)] ?? 1000
}

/**
 * Calculates the total purse deduction for a list of retentions.
 */
export function calculateTotalRetentionDeduction(
  retentions: { price: number }[]
): number {
  return retentions.reduce((sum, r) => sum + Math.max(0, r.price), 0)
}

/**
 * Calculates the remaining auction purse after retention deductions.
 */
export function calculateRemainingPurse(
  startingPurse: number,
  totalDeduction: number
): number {
  return Math.max(0, startingPurse - totalDeduction)
}

/**
 * Validates a proposed franchise retention submission against domain rules.
 */
export function validateRetentionList(
  retentions: {
    playerId: string
    isOverseas: boolean
    isUncapped: boolean
    price: number
  }[],
  options: {
    startingPurse: number
    maxRetentions?: number
    maxOverseas?: number
  }
): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const maxRet = options.maxRetentions ?? OFFICIAL_RETENTION_SLABS.maxTotal
  const maxOvs = options.maxOverseas ?? 6

  if (retentions.length > maxRet) {
    errors.push(`Retention limit exceeded: maximum allowed is ${maxRet} players (got ${retentions.length})`)
  }

  const seenIds = new Set<string>()
  for (const r of retentions) {
    if (seenIds.has(r.playerId)) {
      errors.push(`Duplicate player retention: player ${r.playerId} appears multiple times`)
    }
    seenIds.add(r.playerId)

    if (r.price < 0) {
      errors.push(`Invalid retention price: price cannot be negative (got ${r.price})`)
    }
  }

  const overseasCount = retentions.filter((r) => r.isOverseas).length
  if (overseasCount > maxOvs) {
    errors.push(`Overseas limit exceeded: max ${maxOvs} overseas retentions allowed (got ${overseasCount})`)
  }

  const totalDeduction = calculateTotalRetentionDeduction(retentions)
  if (totalDeduction > options.startingPurse) {
    errors.push(
      `Insufficient purse: total retention deduction (₹${totalDeduction} L) exceeds starting purse (₹${options.startingPurse} L)`
    )
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}
