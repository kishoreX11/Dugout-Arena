/**
 * Dugout Arena — database seed.
 *
 * ALL players, franchises and statistics are ORIGINAL, ILLUSTRATIVE SAMPLE DATA
 * created for this game. They are not real athletes and no affiliation with any
 * real league, board or franchise is claimed or implied.
 *
 * Run: bun prisma/seed.ts   (after `bun run db:push`)
 */

import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

// ── Deterministic RNG so seeded stats are stable across reseeds ──────────────

function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(seed: number) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Role = 'BATTER' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKETKEEPER'

interface SeedPlayer {
  name: string
  role: Role
  nationality: string
  bat: string
  bowl: string
  rating: number
  marquee?: boolean
}

function basePriceFor(p: SeedPlayer): number {
  if (p.marquee) return 200
  if (p.rating >= 86) return 200
  if (p.rating >= 82) return 150
  if (p.rating >= 76) return 100
  if (p.rating >= 68) return 50
  return 20
}

function keyFor(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function statsFor(p: SeedPlayer): string {
  const rand = mulberry32(hashString(p.name))
  const j = (min: number, max: number) => Math.round(min + rand() * (max - min))
  const r = p.rating
  const matches = j(24, 40 + r)
  const stats: Record<string, number> = { matches, sample: 1 }

  if (p.role === 'BATTER' || p.role === 'WICKETKEEPER' || p.role === 'ALL_ROUNDER') {
    const runs = Math.round(r * 31 + j(-180, 180))
    stats.runs = runs
    stats.battingAverage = Math.round((18 + (r - 55) * 0.42 + rand() * 3) * 10) / 10
    stats.strikeRate = Math.round((112 + (r - 55) * 1.05 + rand() * 8) * 10) / 10
  }
  if (p.role === 'BOWLER' || p.role === 'ALL_ROUNDER') {
    stats.wickets = Math.round(r * 1.05 + j(-14, 14))
    stats.economy = Math.round((9.4 - (r - 55) * 0.045 + rand() * 0.5) * 10) / 10
    stats.bowlingAverage = Math.round((34 - (r - 55) * 0.35 + rand() * 2) * 10) / 10
  }
  if (p.role === 'WICKETKEEPER') {
    stats.dismissals = Math.round(matches * (0.8 + rand() * 0.5))
  }
  return JSON.stringify(stats)
}

// ── The catalog: 86 original fictional cricketers ────────────────────────────

const PLAYERS: SeedPlayer[] = [
  // Marquee superstars (8)
  { name: 'Aarav Rane', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 92, marquee: true },
  { name: 'Kabir Malhotra', role: 'BATTER', nationality: 'India', bat: 'Left-hand bat', bowl: '', rating: 90, marquee: true },
  { name: 'Devraj Karki', role: 'WICKETKEEPER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 87, marquee: true },
  { name: 'Rehan Qureshi', role: 'ALL_ROUNDER', nationality: 'India', bat: 'Left-hand bat', bowl: 'Left-arm medium-fast', rating: 89, marquee: true },
  { name: 'Vihaan Sisodia', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 88, marquee: true },
  { name: 'Marcus Whitfield', role: 'ALL_ROUNDER', nationality: 'Australia', bat: 'Right-hand bat', bowl: 'Right-arm fast-medium', rating: 90, marquee: true },
  { name: 'Trent Mallory', role: 'BATTER', nationality: 'New Zealand', bat: 'Left-hand bat', bowl: '', rating: 86, marquee: true },
  { name: 'Jaco van Reenen', role: 'BOWLER', nationality: 'South Africa', bat: 'Left-hand bat', bowl: 'Right-arm fast', rating: 85, marquee: true },

  // India — batters
  { name: 'Rudraksh Chauhan', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 84 },
  { name: 'Devansh Pillai', role: 'BATTER', nationality: 'India', bat: 'Left-hand bat', bowl: '', rating: 82 },
  { name: 'Shaurya Bishnoi', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 81 },
  { name: 'Aditya Menon', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 79 },
  { name: 'Parth Rawal', role: 'BATTER', nationality: 'India', bat: 'Left-hand bat', bowl: '', rating: 78 },
  { name: 'Vivaan Kandwal', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 74 },
  { name: 'Harshad Zaveri', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 72 },
  { name: 'Nikhil Sarna', role: 'BATTER', nationality: 'India', bat: 'Left-hand bat', bowl: '', rating: 71 },
  { name: 'Omkar Deshmukh', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 68 },
  { name: 'Sushant Kale', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 65 },
  { name: 'Reyansh Kotak', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 63 },
  { name: 'Aariz Hussain', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 61 },
  { name: 'Kanishk Saikia', role: 'BATTER', nationality: 'India', bat: 'Left-hand bat', bowl: '', rating: 59 },
  { name: 'Yuvan Menda', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 57 },
  { name: 'Balraj Sandhu', role: 'BATTER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 55 },

  // India — wicketkeepers
  { name: 'Saransh Chhibber', role: 'WICKETKEEPER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 76 },
  { name: 'Aryan Bhatnagar', role: 'WICKETKEEPER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 72 },
  { name: 'Kunal Vaidya', role: 'WICKETKEEPER', nationality: 'India', bat: 'Left-hand bat', bowl: '', rating: 70 },
  { name: 'Dhruv Sequeira', role: 'WICKETKEEPER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 68 },
  { name: 'Tanmay Gokhale', role: 'WICKETKEEPER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 65 },
  { name: 'Jatin Sabharwal', role: 'WICKETKEEPER', nationality: 'India', bat: 'Right-hand bat', bowl: '', rating: 62 },
  { name: 'Ishaan Dutt', role: 'WICKETKEEPER', nationality: 'India', bat: 'Left-hand bat', bowl: '', rating: 58 },

  // India — all-rounders
  { name: 'Veer Dhillon', role: 'ALL_ROUNDER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm medium-fast', rating: 82 },
  { name: 'Madhav Chandel', role: 'ALL_ROUNDER', nationality: 'India', bat: 'Left-hand bat', bowl: 'Right-arm offbreak', rating: 78 },
  { name: 'Kartikey Ojha', role: 'ALL_ROUNDER', nationality: 'India', bat: 'Left-hand bat', bowl: 'Left-arm orthodox', rating: 75 },
  { name: 'Samar Vasudevan', role: 'ALL_ROUNDER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm medium', rating: 73 },
  { name: 'Nirmal Kag', role: 'ALL_ROUNDER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Left-arm unorthodox', rating: 70 },
  { name: 'Abhimanyu Rathi', role: 'ALL_ROUNDER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm offbreak', rating: 68 },
  { name: 'Zorawar Bundela', role: 'ALL_ROUNDER', nationality: 'India', bat: 'Left-hand bat', bowl: 'Right-arm medium', rating: 66 },
  { name: 'Farhan Meer', role: 'ALL_ROUNDER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Left-arm medium', rating: 64 },
  { name: 'Hriday Ghosh', role: 'ALL_ROUNDER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm legbreak', rating: 61 },

  // India — bowlers
  { name: 'Aakash Rout', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 81 },
  { name: 'Gurkirat Sohal', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm fast-medium', rating: 78 },
  { name: 'Zeeshan Haider', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 76 },
  { name: 'Krishna Iyengar', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm offbreak', rating: 74 },
  { name: 'Shivam Barman', role: 'BOWLER', nationality: 'India', bat: 'Left-hand bat', bowl: 'Left-arm medium-fast', rating: 73 },
  { name: 'Mohit Sajwan', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 71 },
  { name: 'Deepak Ratha', role: 'BOWLER', nationality: 'India', bat: 'Left-hand bat', bowl: 'Left-arm orthodox', rating: 70 },
  { name: 'Rajat Bagchi', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm fast-medium', rating: 68 },
  { name: 'Pranjal Bhuyan', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm offbreak', rating: 67 },
  { name: 'Tarun Bhatia', role: 'BOWLER', nationality: 'India', bat: 'Left-hand bat', bowl: 'Left-arm orthodox', rating: 64 },
  { name: 'Anirudh Bhatt', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 63 },
  { name: 'Vineet Sirohi', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm legbreak', rating: 61 },
  { name: 'Anmol Qazi', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 60 },
  { name: 'Bhavesh Naik', role: 'BOWLER', nationality: 'India', bat: 'Left-hand bat', bowl: 'Left-arm medium', rating: 58 },
  { name: 'Sameer Ayali', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 57 },
  { name: 'Chetan Kolhe', role: 'BOWLER', nationality: 'India', bat: 'Left-hand bat', bowl: 'Left-arm orthodox', rating: 56 },
  { name: 'Dinesh Bauri', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm offbreak', rating: 55 },
  { name: 'Prabal Pradhan', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm medium-fast', rating: 59 },
  { name: 'Yogesh Kamat', role: 'BOWLER', nationality: 'India', bat: 'Right-hand bat', bowl: 'Right-arm legbreak', rating: 54 },

  // Overseas — Australia
  { name: 'Lachlan Foley', role: 'BOWLER', nationality: 'Australia', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 80 },
  { name: 'Callum Prescott', role: 'WICKETKEEPER', nationality: 'Australia', bat: 'Left-hand bat', bowl: '', rating: 77 },
  { name: 'Hugh Sherwood', role: 'BATTER', nationality: 'Australia', bat: 'Right-hand bat', bowl: '', rating: 63 },
  { name: 'Elliot Raikes', role: 'BATTER', nationality: 'Australia', bat: 'Left-hand bat', bowl: '', rating: 66 },
  { name: 'Josh Kinsella', role: 'ALL_ROUNDER', nationality: 'Australia', bat: 'Right-hand bat', bowl: 'Right-arm medium', rating: 68 },

  // Overseas — England
  { name: 'Chris Braxton', role: 'BOWLER', nationality: 'England', bat: 'Right-hand bat', bowl: 'Right-arm fast-medium', rating: 82 },
  { name: 'Olly Sanderson', role: 'ALL_ROUNDER', nationality: 'England', bat: 'Left-hand bat', bowl: 'Right-arm medium', rating: 74 },
  { name: 'Ben Arkwright', role: 'BOWLER', nationality: 'England', bat: 'Left-hand bat', bowl: 'Left-arm fast', rating: 71 },
  { name: 'Sam Perrin', role: 'BATTER', nationality: 'England', bat: 'Left-hand bat', bowl: '', rating: 70 },
  { name: 'Elliot Hartley', role: 'WICKETKEEPER', nationality: 'England', bat: 'Right-hand bat', bowl: '', rating: 62 },

  // Overseas — South Africa
  { name: 'Kobus du Preez', role: 'BATTER', nationality: 'South Africa', bat: 'Right-hand bat', bowl: '', rating: 75 },
  { name: 'Pieter Neethling', role: 'WICKETKEEPER', nationality: 'South Africa', bat: 'Right-hand bat', bowl: '', rating: 70 },
  { name: 'Jean-Pierre Lamont', role: 'BOWLER', nationality: 'South Africa', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 61 },
  { name: 'Riaan Vosloo', role: 'ALL_ROUNDER', nationality: 'South Africa', bat: 'Left-hand bat', bowl: 'Right-arm offbreak', rating: 66 },

  // Overseas — New Zealand
  { name: 'Ryan Steadman', role: 'BOWLER', nationality: 'New Zealand', bat: 'Right-hand bat', bowl: 'Right-arm offbreak', rating: 73 },
  { name: 'Nathan Blythe', role: 'BATTER', nationality: 'New Zealand', bat: 'Right-hand bat', bowl: '', rating: 67 },
  { name: 'Dylan Fitchett', role: 'BOWLER', nationality: 'New Zealand', bat: 'Left-hand bat', bowl: 'Left-arm medium-fast', rating: 64 },

  // Overseas — West Indies
  { name: 'Dwight Marley', role: 'ALL_ROUNDER', nationality: 'West Indies', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 80 },
  { name: 'Sheldon Burrows', role: 'BOWLER', nationality: 'West Indies', bat: 'Right-hand bat', bowl: 'Right-arm fast', rating: 69 },
  { name: 'Marlon Duncan', role: 'WICKETKEEPER', nationality: 'West Indies', bat: 'Left-hand bat', bowl: '', rating: 66 },
  { name: 'Rakheem Corbin', role: 'BATTER', nationality: 'West Indies', bat: 'Left-hand bat', bowl: '', rating: 72 },
  { name: 'Tevin Cuffy', role: 'BOWLER', nationality: 'West Indies', bat: 'Right-hand bat', bowl: 'Right-arm medium-fast', rating: 59 },

  // Overseas — Afghanistan
  { name: 'Waqar Nabi', role: 'BOWLER', nationality: 'Afghanistan', bat: 'Right-hand bat', bowl: 'Right-arm legbreak', rating: 75 },
  { name: 'Faridoon Azizi', role: 'ALL_ROUNDER', nationality: 'Afghanistan', bat: 'Right-hand bat', bowl: 'Right-arm offbreak', rating: 66 },
  { name: 'Hashmat Sultani', role: 'BATTER', nationality: 'Afghanistan', bat: 'Right-hand bat', bowl: '', rating: 70 },

  // Overseas — Sri Lanka
  { name: 'Kavish Perera', role: 'BATTER', nationality: 'Sri Lanka', bat: 'Right-hand bat', bowl: '', rating: 71 },
  { name: 'Sahan Bandara', role: 'BOWLER', nationality: 'Sri Lanka', bat: 'Left-hand bat', bowl: 'Left-arm orthodox', rating: 63 },

  // Overseas — Bangladesh
  { name: 'Rafiul Karim', role: 'BOWLER', nationality: 'Bangladesh', bat: 'Left-hand bat', bowl: 'Left-arm fast-medium', rating: 67 },
  { name: 'Tanvir Ahamed', role: 'BOWLER', nationality: 'Bangladesh', bat: 'Right-hand bat', bowl: 'Right-arm offbreak', rating: 60 },
]

const FRANCHISES = [
  { key: 'chennai-super-kings', name: 'Chennai Super Kings', city: 'Chennai', shortName: 'CSK', primaryColor: '#F9CD05', secondaryColor: '#005FAC', order: 1 },
  { key: 'mumbai-indians', name: 'Mumbai Indians', city: 'Mumbai', shortName: 'MI', primaryColor: '#004BA0', secondaryColor: '#D1AB3E', order: 2 },
  { key: 'royal-challengers-bengaluru', name: 'Royal Challengers Bengaluru', city: 'Bengaluru', shortName: 'RCB', primaryColor: '#EC1C24', secondaryColor: '#2B2A29', order: 3 },
  { key: 'kolkata-knight-riders', name: 'Kolkata Knight Riders', city: 'Kolkata', shortName: 'KKR', primaryColor: '#3A225D', secondaryColor: '#F7D54E', order: 4 },
  { key: 'rajasthan-royals', name: 'Rajasthan Royals', city: 'Jaipur', shortName: 'RR', primaryColor: '#EA1A85', secondaryColor: '#001D48', order: 5 },
  { key: 'sunrisers-hyderabad', name: 'Sunrisers Hyderabad', city: 'Hyderabad', shortName: 'SRH', primaryColor: '#F26522', secondaryColor: '#000000', order: 6 },
  { key: 'delhi-capitals', name: 'Delhi Capitals', city: 'Delhi', shortName: 'DC', primaryColor: '#004C97', secondaryColor: '#EF1B23', order: 7 },
  { key: 'punjab-kings', name: 'Punjab Kings', city: 'Mohali', shortName: 'PBKS', primaryColor: '#ED1B24', secondaryColor: '#DCDDDF', order: 8 },
  { key: 'gujarat-titans', name: 'Gujarat Titans', city: 'Ahmedabad', shortName: 'GT', primaryColor: '#1C1C2B', secondaryColor: '#D4AF37', order: 9 },
  { key: 'lucknow-super-giants', name: 'Lucknow Super Giants', city: 'Lucknow', shortName: 'LSG', primaryColor: '#0057B7', secondaryColor: '#FF8200', order: 10 },
]

const RULE_PROFILES = [
  {
    name: 'Mega Auction',
    version: 1,
    format: 'MEGA',
    purse: 9000,
    minSquad: 8,
    maxSquad: 14,
    maxOverseas: 6,
    bidTiersJson: JSON.stringify([{ upTo: 100, step: 10 }, { upTo: 300, step: 20 }, { upTo: 99999, step: 50 }]),
    bidSeconds: 14,
    extensionSeconds: 8,
    nominationSeconds: 25,
    allowSpectators: true,
    spectatorChat: true,
    enforceMinSquadReserve: true,
    marqueeFirst: true,
  },
  {
    name: 'Mini Auction',
    version: 1,
    format: 'MINI',
    purse: 2400,
    minSquad: 6,
    maxSquad: 8,
    maxOverseas: 4,
    bidTiersJson: JSON.stringify([{ upTo: 50, step: 5 }, { upTo: 150, step: 10 }, { upTo: 99999, step: 25 }]),
    bidSeconds: 12,
    extensionSeconds: 6,
    nominationSeconds: 20,
    allowSpectators: true,
    spectatorChat: true,
    enforceMinSquadReserve: true,
    marqueeFirst: false,
  },
]

async function main() {
  console.log('Seeding Dugout Arena catalog…')

  for (const f of FRANCHISES) {
    await db.franchise.upsert({ where: { key: f.key }, update: f, create: f })
  }
  console.log(`✔ ${FRANCHISES.length} franchises`)

  for (const p of PLAYERS) {
    const data = {
      key: keyFor(p.name),
      name: p.name,
      role: p.role,
      nationality: p.nationality,
      isOverseas: p.nationality !== 'India',
      battingStyle: p.bat,
      bowlingStyle: p.bowl,
      basePrice: basePriceFor(p),
      rating: p.rating,
      isMarquee: p.marquee === true,
      statsJson: statsFor(p),
    }
    await db.player.upsert({ where: { key: data.key }, update: data, create: data })
  }
  console.log(`✔ ${PLAYERS.length} players (illustrative sample data)`)

  for (const rp of RULE_PROFILES) {
    const existing = await db.ruleProfile.findFirst({ where: { name: rp.name, version: rp.version } })
    if (existing) {
      await db.ruleProfile.update({ where: { id: existing.id }, data: rp })
    } else {
      await db.ruleProfile.create({ data: rp })
    }
  }
  console.log(`✔ ${RULE_PROFILES.length} rule profiles`)
  console.log('Seed complete.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
