import type { Metadata } from 'next'
import Link from 'next/link'
import {
  ArrowRight,
  Crown,
  Gavel,
  Globe,
  History,
  Lock,
  ScrollText,
  SearchX,
  Ticket,
  Users,
} from 'lucide-react'
import { db } from '@/lib/db'
import { ROOM_CODE_LENGTH } from '@shared/constants'
import { roleShortLabel, squadRoleCounts, formatPrice } from '@shared/rules'
import type { FranchiseDTO, LotStatus, PlayerRole, RoomStatus } from '@shared/types'
import { toFranchiseDTO, toPlayerDTO } from '@/lib/serialize'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { EmptyState, RoleBadge, SectionHeading, StatusPill } from '@/components/ui-bits'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PlayerAvatar } from '@/components/player-avatar'
import { PriceTag } from '@/components/price'
import { ShareResultsButton } from '@/components/results/share-button'
import { LotTimeline, type TimelineLot } from '@/components/results/lot-timeline'
import { MatchInsights, type MatchInsightsData } from '@/components/results/match-insights'
import { TaleOfTheTape, type TapeSide } from '@/components/results/tale-of-tape'
import { CopySquadButton } from '@/components/results/copy-squad-button'
import { generateRoomResults } from '@/lib/results'
import { StandingsTable } from '@/components/results/standings-table'
import { PlayerResultsTable } from '@/components/results/player-results-table'
import { AuctionAnalyticsView } from '@/components/results/auction-analytics'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export const dynamic = 'force-dynamic'

// ── types local to this page ─────────────────────────────────────────────────

interface SquadRow {
  playerId: string
  name: string
  role: PlayerRole
  price: number
  isOverseas: boolean
  isMarquee: boolean
  acquisitionType: 'AUCTION' | 'RETAINED'
}

interface TeamCard {
  franchise: FranchiseDTO
  spent: number
  remaining: number
  squad: SquadRow[]
  overseas: number
  roles: Record<PlayerRole, number>
  retainedCount?: number
  auctionCount?: number
  minSquadSatisfied?: boolean
  maxSquadRespected?: boolean
}

const DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function statusBanner(status: RoomStatus): { title: string; body: string } {
  switch (status) {
    case 'LOBBY':
      return {
        title: 'Still in the lobby',
        body: 'This auction has not started yet — franchises are still being claimed. Jump into the room to take a seat.',
      }
    case 'LIVE':
      return {
        title: 'This auction is still LIVE',
        body: 'The hammer has not fallen for the last time. Join the room to catch the action as it happens.',
      }
    case 'PAUSED':
      return {
        title: 'This auction is paused',
        body: 'The commissioner has called a strategic time-out. Join the room to be there for the resumption.',
      }
    case 'CLOSED':
      return {
        title: 'This auction was closed early',
        body: 'A moderator closed this room before the gavel fell for the last time. Squads below are as they stood.',
      }
    default:
      return { title: '', body: '' }
  }
}

// ── metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params
  const room = await db.room.findUnique({
    where: { code: (code ?? '').toUpperCase().slice(0, ROOM_CODE_LENGTH) },
    select: { name: true },
  })
  if (!room) return { title: 'Results not found' }
  return {
    title: `${room.name} — Results`,
    description: `Final squads, top buys and the full lot-by-lot timeline for “${room.name}” on Dugout Arena.`,
  }
}

// ── page ─────────────────────────────────────────────────────────────────────

export default async function ResultsPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const roomCode = (code ?? '').toUpperCase().slice(0, ROOM_CODE_LENGTH)

  const room = await db.room.findUnique({
    where: { code: roomCode },
    include: {
      ruleProfile: true,
      // ALL participants ever — post-room views show who was AT the table; the
      // engine flips isActive on disconnect and that must not erase squads.
      participants: { select: { role: true, franchiseId: true } },
      // bids in escalation order (createdAt asc, id tiebreak — matches the replay derivation)
      lots: {
        orderBy: { seq: 'asc' },
        include: { bids: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } },
      },
      squadEntries: true,
    },
  })

  const roomResults = await generateRoomResults(roomCode)

  if (!room || !roomResults) {
    return (
      <>
        <SiteNav />
        <main id="main" className="flex-1">
          <div className="floodlight">
            <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
              <div className="rounded-xl border bg-card">
                <EmptyState
                  icon={SearchX}
                  title="Room not found"
                  description={`No auction matches the code “${roomCode}”. Double-check the code with the host — or see what's on tonight.`}
                  action={
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button asChild>
                        <Link href="/play">Back to Play</Link>
                      </Button>
                      <Button asChild variant="outline">
                        <Link href="/auctions">Browse auctions</Link>
                      </Button>
                    </div>
                  }
                />
              </div>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    )
  }

  // ── franchises: rows for every id in the room, in the room's own order ──────
  let franchiseIds: string[] = []
  try {
    const parsed = JSON.parse(room.franchiseIdsJson) as unknown
    if (Array.isArray(parsed)) franchiseIds = parsed.filter((v): v is string => typeof v === 'string')
  } catch {
    franchiseIds = []
  }
  const franchiseRows = franchiseIds.length
    ? await db.franchise.findMany({ where: { id: { in: franchiseIds } } })
    : []
  const byId = new Map(franchiseRows.map((f) => [f.id, toFranchiseDTO(f)]))
  const franchises = franchiseIds.map((id) => byId.get(id)).filter((f): f is FranchiseDTO => !!f)

  // Player rows referenced by lots + squads (no Prisma relation between
  // AuctionLot/SquadEntry and Player — fetch by id and map).
  const playerIds = new Set<string>([
    ...room.lots.map((l) => l.playerId),
    ...room.squadEntries.map((e) => e.playerId),
  ])
  const playerRows = playerIds.size
    ? await db.player.findMany({ where: { id: { in: [...playerIds] } } })
    : []
  const playersById = new Map(playerRows.map((p) => [p.id, toPlayerDTO(p)]))

  // Teams = room franchises claimed by an active participant.
  const claimed = new Set(
    room.participants.map((p) => p.franchiseId).filter((id): id is string => !!id)
  )
  const purse = room.ruleProfile.purse
  const maxSquad = room.ruleProfile.maxSquad
  const maxOverseas = room.ruleProfile.maxOverseas

  const teams: TeamCard[] = franchises
    .filter((f) => claimed.has(f.id))
    .map((franchise) => {
      const squad: SquadRow[] = room.squadEntries
        .filter((e) => e.franchiseId === franchise.id)
        .map((e) => {
          const p = playersById.get(e.playerId)
          const acq: 'AUCTION' | 'RETAINED' = (e as any).acquisitionType ?? (e.lotId ? 'AUCTION' : 'RETAINED')
          return p
            ? {
                playerId: p.id,
                name: p.name,
                role: p.role,
                price: e.price,
                isOverseas: p.isOverseas,
                isMarquee: p.isMarquee,
                acquisitionType: acq,
              }
            : null
        })
        .filter((s): s is SquadRow => s !== null)
        .sort((a, b) => b.price - a.price || a.name.localeCompare(b.name))
      const spent = squad.reduce((sum, s) => sum + s.price, 0)
      const retainedCount = squad.filter((s) => s.acquisitionType === 'RETAINED').length
      const auctionCount = squad.filter((s) => s.acquisitionType === 'AUCTION').length
      const minSquad = room.ruleProfile.minSquad
      const maxSquadLimit = room.ruleProfile.maxSquad

      return {
        franchise,
        spent,
        remaining: purse - spent,
        squad,
        overseas: squad.filter((s) => s.isOverseas).length,
        roles: squadRoleCounts(squad.map((s) => s.role)),
        retainedCount,
        auctionCount,
        minSquadSatisfied: squad.length >= minSquad,
        maxSquadRespected: squad.length <= maxSquadLimit,
      }
    })

  // ── lot-level aggregates ───────────────────────────────────────────────────
  const lots: TimelineLot[] = []
  for (const lot of room.lots) {
    const p = playersById.get(lot.playerId)
    if (!p) continue
    const bidLadder = lot.bids
      .map((b) => {
        const f = byId.get(b.franchiseId)
        return f ? { franchise: f, amount: b.amount } : null
      })
      .filter((b): b is { franchise: FranchiseDTO; amount: number } => b !== null)
    lots.push({
      seq: lot.seq,
      playerName: p.name,
      role: p.role,
      status: lot.status as LotStatus,
      franchise: lot.soldToFranchiseId ? byId.get(lot.soldToFranchiseId) ?? null : null,
      price: lot.soldPrice,
      basePrice: p.basePrice,
      bidLadder,
    })
  }

  const soldLots = lots.filter((l) => l.status === 'SOLD' && l.price !== null)
  const unsoldLots = lots.filter((l) => l.status === 'UNSOLD')
  const totalBids = lots.reduce((sum, l) => sum + l.bidLadder.length, 0)
  const totalSpend = soldLots.reduce((sum, l) => sum + (l.price ?? 0), 0)
  const topPurchases = [...soldLots].sort((a, b) => (b.price ?? 0) - (a.price ?? 0)).slice(0, 5)
  const biggest = topPurchases[0] ?? null

  // ── match insights (analysis desk) — derived from the same rows ──────────
  const bidsByFranchise = new Map<string, number>()
  for (const l of lots) {
    for (const b of l.bidLadder) {
      bidsByFranchise.set(b.franchise.id, (bidsByFranchise.get(b.franchise.id) ?? 0) + 1)
    }
  }
  let busiest: MatchInsightsData['busiest'] = null
  if (bidsByFranchise.size > 0) {
    let bestId: string | null = null
    let bestN = -1
    for (const [fid, n] of bidsByFranchise) {
      if (n > bestN) {
        bestN = n
        bestId = fid
      }
    }
    const f = bestId ? byId.get(bestId) : undefined
    if (f) busiest = { franchise: f, bids: bestN }
  }

  let longestWar: MatchInsightsData['longestWar'] = null
  for (const l of lots) {
    if (l.bidLadder.length < 2) continue // a war needs a rival
    if (!longestWar || l.bidLadder.length > longestWar.bids) {
      longestWar = {
        seq: l.seq,
        playerName: l.playerName,
        role: l.role,
        bids: l.bidLadder.length,
        outcome: l.status === 'SOLD' ? 'SOLD' : 'UNSOLD',
        franchise: l.franchise,
        price: l.price,
      }
    }
  }

  let steal: MatchInsightsData['steal'] = null
  if (soldLots.length > 0) {
    let bestRatio = -1
    for (const lot of room.lots) {
      if (lot.status !== 'SOLD' || lot.soldPrice == null) continue
      const p = playersById.get(lot.playerId)
      if (!p) continue
      const ratio = p.rating / Math.max(lot.soldPrice / 100, 1) // rating points per crore
      if (ratio > bestRatio) {
        bestRatio = ratio
        steal = {
          seq: lot.seq,
          playerName: p.name,
          role: p.role,
          rating: p.rating,
          price: lot.soldPrice,
          franchise: lot.soldToFranchiseId ? byId.get(lot.soldToFranchiseId) ?? null : null,
        }
      }
    }
  }

  let tempo: MatchInsightsData['tempo'] = null
  let reading: string | null = null
  if (room.lots.length > 0) {
    const avg = totalBids / room.lots.length
    const character =
      totalBids === 0
        ? 'The gavel did all the talking'
        : avg < 1.5
          ? 'A measured night'
          : avg < 3
            ? 'A proper contest'
            : 'An out-and-out war zone'
    tempo = { avg, lots: room.lots.length, totalBids, character }
    const lotsWord = room.lots.length === 1 ? 'lot' : 'lots'
    reading = `${room.lots.length} ${lotsWord} under the hammer, ${soldLots.length} sold${
      totalSpend > 0 ? ` for ${formatPrice(totalSpend)}` : ''
    } — ${character.toLowerCase()}.${
      biggest && biggest.price != null
        ? ` The heaviest cheque of the night was ${biggest.playerName} at ${formatPrice(biggest.price)}`
        : ''
    }${
      steal && steal.seq !== biggest?.seq
        ? `; the quiet value pick was ${steal.playerName} at ${formatPrice(steal.price)}.`
        : '.'
    }`
  }
  const hasInsights = !!(busiest || longestWar || steal || tempo)

  // ── tale of the tape: the two heaviest spenders, head to head ────────────
  const tapeSides: TapeSide[] = [...teams]
    .sort((a, b) => b.spent - a.spent)
    .slice(0, 2)
    .map((t) => ({
      franchise: t.franchise,
      spent: t.spent,
      remaining: t.remaining,
      squadSize: t.squad.length,
      overseas: t.overseas,
      avgPrice: t.squad.length > 0 ? Math.round(t.spent / t.squad.length) : null,
      biggestName: t.squad[0]?.name ?? null,
      biggestPrice: t.squad[0]?.price ?? null,
      bids: bidsByFranchise.get(t.franchise.id) ?? 0,
    }))
  const hasTape = tapeSides.length === 2

  const completed = room.status === 'COMPLETED'
  const banner = completed ? null : statusBanner(room.status as RoomStatus)

  return (
    <>
      <SiteNav />
      <main id="main" className="flex-1">
        {/* ── Header band ─────────────────────────────────────────────────── */}
        <section className="floodlight border-b border-border/70">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
            <p className="eyebrow text-primary">Auction results</p>
            <div className="mt-3 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0 space-y-4">
                <h1 className="font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl lg:text-5xl">
                  {room.name}
                </h1>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={room.status as RoomStatus} />
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 font-condensed text-xs font-semibold uppercase tracking-wider">
                    <Gavel className="size-3.5 text-gold" aria-hidden="true" />
                    {room.format === 'MEGA' ? 'Mega auction' : 'Mini auction'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground">
                    {room.isPublic ? (
                      <>
                        <Globe className="size-3.5" aria-hidden="true" /> Public
                      </>
                    ) : (
                      <>
                        <Lock className="size-3.5" aria-hidden="true" /> Private
                      </>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 font-display text-xs font-semibold tracking-[0.2em] tnum">
                    <Ticket className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {room.code}
                  </span>
                  <span className="text-xs text-muted-foreground tnum">
                    {DATE_FMT.format(room.createdAt)}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ShareResultsButton roomName={room.name} />
                <Button asChild variant="outline">
                  <Link href={`/replay/${room.code}`}>
                    <History className="size-4" aria-hidden="true" />
                    Run it back
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={`/room/${room.code}`}>
                    Open room
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </div>

            {banner && (
              <div
                role="status"
                className="mt-6 flex flex-col gap-3 rounded-xl border border-gold/40 bg-gold/10 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-display font-semibold text-gold">{banner.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{banner.body}</p>
                </div>
                <Button asChild size="sm" className="shrink-0">
                  <Link href={`/room/${room.code}`}>Join the room</Link>
                </Button>
              </div>
            )}
          </div>
        </section>

        <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6 sm:py-14 sm:space-y-16">
          {/* ── Summary stat strip ────────────────────────────────────────── */}
          <section aria-label="Auction summary">
            <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-xl border bg-card p-4 sm:p-6">
                <div className="flex items-center gap-2.5">
                  <SummaryTile icon={Users} className="bg-primary/15 text-primary" />
                  <dt className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    Players sold
                  </dt>
                </div>
                <dd className="mt-3 font-display text-3xl font-bold tnum sm:text-4xl">
                  {soldLots.length}
                </dd>
                <p className="mt-1 text-xs text-muted-foreground">
                  of {room.lots.length === 0 ? room.poolSize : room.lots.length} under the hammer
                </p>
              </div>
              <div className="rounded-xl border bg-card p-4 sm:p-6">
                <div className="flex items-center gap-2.5">
                  <SummaryTile icon={Gavel} className="bg-gold/15 text-gold" />
                  <dt className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    Total spend
                  </dt>
                </div>
                <dd className="mt-3">
                  <PriceTag lakh={totalSpend} size="xl" />
                </dd>
                <p className="mt-1 text-xs text-muted-foreground">
                  play money across {soldLots.length} sales
                </p>
              </div>
              <div className="rounded-xl border bg-card p-4 sm:p-6">
                <div className="flex items-center gap-2.5">
                  <SummaryTile icon={Crown} className="bg-gold/15 text-gold" />
                  <dt className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    Biggest buy
                  </dt>
                </div>
                {biggest && biggest.franchise ? (
                  <dd className="mt-3 flex items-center gap-2">
                    <FranchiseCrest franchise={biggest.franchise} size="md" />
                    <span className="min-w-0">
                      <span className="block truncate font-display text-base font-semibold leading-tight">
                        {biggest.playerName}
                      </span>
                      <PriceTag lakh={biggest.price ?? 0} size="sm" className="text-gold" />
                    </span>
                  </dd>
                ) : (
                  <dd className="mt-3 font-display text-base font-semibold text-muted-foreground">
                    No sales yet
                  </dd>
                )}
              </div>
              <div className="rounded-xl border bg-card p-4 sm:p-6">
                <div className="flex items-center gap-2.5">
                  <SummaryTile icon={Ticket} className="bg-muted text-muted-foreground" />
                  <dt className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    Unsold
                  </dt>
                </div>
                <dd className="mt-3 font-display text-3xl font-bold tnum text-muted-foreground sm:text-4xl">
                  {unsoldLots.length}
                </dd>
                <p className="mt-1 text-xs text-muted-foreground">
                  {unsoldLots.length === 0 ? 'every lot found a home' : 'went back to the pool'}
                </p>
              </div>
            </dl>
          </section>

          {/* ── Final Standings & Team Comparison ──────────────────────────── */}
          <section aria-label="Final standings">
            <SectionHeading
              eyebrow="Team comparison"
              title="Final standings & comparison"
              description="Factual team-by-team comparison of squad sizes, expenditures, remaining purses, overseas counts, and rule compliance."
            />
            <div className="mt-6">
              <StandingsTable standings={roomResults.standings} />
            </div>
          </section>

          {/* ── Auction Analytics & Role Breakdown ────────────────────────── */}
          <section aria-label="Auction analytics">
            <SectionHeading
              eyebrow="Auction data"
              title="Auction summary & analytics"
              description="Deep dive into total expenditures, price extremes, overseas distributions, role breakdowns, and set sales progression."
            />
            <div className="mt-6">
              <AuctionAnalyticsView analytics={roomResults.analytics} />
            </div>
          </section>

          {/* ── Player-wise Auction Results with Filters ──────────────────── */}
          <section aria-label="Player outcomes">
            <SectionHeading
              eyebrow="Every player"
              title="Player-wise auction outcomes"
              description="Search and filter through all sold, retained, and unsold players. Filter by role, franchise, status, or nationality."
            />
            <div className="mt-6">
              <PlayerResultsTable outcomes={roomResults.playerOutcomes} franchises={franchises} />
            </div>
          </section>

          {/* ── Tale of the tape — head to head ────────────────────────── */}
          {hasTape && (
            <section aria-label="Tale of the tape">
              <SectionHeading
                eyebrow="Tale of the tape"
                title="The night's heavyweights"
                description="The room's two biggest spenders, stat for stat — gold marks who leads each column."
              />
              <div className="mt-6">
                <TaleOfTheTape left={tapeSides[0]} right={tapeSides[1]} />
              </div>
            </section>
          )}

          {/* ── Team squads ───────────────────────────────────────────────── */}
          <section aria-label="Team squads">
            <SectionHeading
              eyebrow="The draft board"
              title="Team squads"
              description={
                completed
                  ? 'Final squads, purses and role balance — freeze-frame of the night.'
                  : 'Squads so far. This board updates as the auction progresses.'
              }
            />
            {teams.length === 0 ? (
              <div className="mt-6 rounded-xl border bg-card">
                <EmptyState
                  icon={Users}
                  title="No teams on the board yet"
                  description="Franchises are claimed in the room lobby. Once owners take their seats, their squads will appear here."
                  action={
                    <Button asChild variant="outline">
                      <Link href={`/room/${room.code}`}>Open the room</Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {teams.map((team) => (
                  <li
                    key={team.franchise.id}
                    className="flex flex-col rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 sm:p-6"
                  >
                    {/* header */}
                    <div className="flex items-center gap-3">
                      <FranchiseCrest franchise={team.franchise} size="lg" />
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-lg font-bold leading-tight">
                          {team.franchise.name}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {team.franchise.city} · {team.franchise.shortName}
                        </p>
                      </div>
                      <CopySquadButton
                        className="ml-auto"
                        franchiseName={team.franchise.name}
                        roomName={room.name}
                        roomCode={room.code}
                        purse={purse}
                        spent={team.spent}
                        maxSquad={maxSquad}
                        overseas={team.overseas}
                        maxOverseas={maxOverseas}
                        squad={team.squad.map((s) => ({
                          name: s.name,
                          role: s.role,
                          price: s.price,
                          isOverseas: s.isOverseas,
                        }))}
                      />
                    </div>

                    {/* purse */}
                    <div className="mt-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          Spent
                        </span>
                        <span className="flex items-baseline gap-1.5">
                          <PriceTag lakh={team.spent} size="sm" />
                          <span className="text-xs text-muted-foreground">/</span>
                          <PriceTag lakh={purse} size="sm" className="text-muted-foreground" />
                        </span>
                      </div>
                      <div
                        className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
                        role="meter"
                        aria-valuemin={0}
                        aria-valuemax={purse}
                        aria-valuenow={team.spent}
                        aria-label={`${team.franchise.name} purse used`}
                      >
                        <div
                          className="h-full rounded-full bg-gold transition-[width] duration-300"
                          style={{ width: `${Math.min(100, purse === 0 ? 0 : (team.spent / purse) * 100)}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        <PriceTag lakh={team.remaining} size="sm" className="text-success" /> left in
                        the purse
                      </p>
                    </div>

                    {/* role balance bar — the at-a-glance squad shape */}
                    {team.squad.length > 0 && (
                      <div
                        className="mt-4"
                        role="img"
                        aria-label={`${team.franchise.name} squad shape: ${roleBarLabel(team.roles, team.squad.length)}`}
                      >
                        <div className="flex h-2 w-full gap-0.5 overflow-hidden">
                          {(Object.keys(team.roles) as PlayerRole[])
                            .filter((r) => team.roles[r] > 0)
                            .map((r, i, arr) => (
                              <div
                                key={r}
                                className={cn(
                                  'h-full flex-1',
                                  ROLE_BAR[r],
                                  i === 0 && 'rounded-l-full',
                                  i === arr.length - 1 && 'rounded-r-full'
                                )}
                                style={{ flexGrow: team.roles[r] }}
                                title={`${roleShortLabel(r)} × ${team.roles[r]}`}
                              />
                            ))}
                        </div>
                      </div>
                    )}

                    {/* composition chips */}
                    <div className="mt-4 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-muted px-1.5 py-0.5 text-[0.6875rem] font-semibold font-condensed uppercase tracking-wider tnum">
                        {team.squad.length}/{maxSquad} squad
                      </span>
                      {team.minSquadSatisfied === false && (
                        <span className="rounded-md bg-destructive/15 text-destructive px-1.5 py-0.5 text-[0.6875rem] font-semibold font-condensed uppercase tracking-wider">
                          Short of min ({room.ruleProfile.minSquad})
                        </span>
                      )}
                      <span className="rounded-md bg-muted px-1.5 py-0.5 text-[0.6875rem] font-semibold font-condensed uppercase tracking-wider tnum">
                        {team.overseas}/{maxOverseas} overseas
                      </span>
                      {(team.retainedCount ?? 0) > 0 && (
                        <span className="rounded-md bg-amber-500/10 text-amber-500 px-1.5 py-0.5 text-[0.6875rem] font-semibold font-condensed uppercase tracking-wider tnum">
                          {team.retainedCount} retained
                        </span>
                      )}
                      {(team.auctionCount ?? 0) > 0 && (
                        <span className="rounded-md bg-primary/10 text-primary px-1.5 py-0.5 text-[0.6875rem] font-semibold font-condensed uppercase tracking-wider tnum">
                          {team.auctionCount} auction buys
                        </span>
                      )}
                      {(Object.keys(team.roles) as PlayerRole[]).map((r) => (
                        <span
                          key={r}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.6875rem] font-semibold font-condensed uppercase tracking-wider tnum',
                            team.roles[r] === 0 ? 'opacity-40' : '',
                            ROLE_CHIP[r]
                          )}
                        >
                          {roleShortLabel(r)} {team.roles[r]}
                        </span>
                      ))}
                    </div>

                    {/* squad list */}
                    {team.squad.length === 0 ? (
                      <p className="mt-4 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-4 text-center text-sm text-muted-foreground">
                        Went home empty-handed — not a single buy tonight.
                      </p>
                    ) : (
                      <ol className="mt-4 max-h-80 divide-y divide-border/70 overflow-y-auto scroll-thin">
                        {team.squad.map((s, i) => (
                          <li key={s.playerId} className="flex items-center gap-3 py-2.5">
                            <span className="w-5 shrink-0 text-right font-condensed text-xs text-muted-foreground tnum">
                              {i + 1}
                            </span>
                            <PlayerAvatar name={s.name} role={s.role} marquee={s.isMarquee} size="sm" />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">
                              {s.name}
                              {s.acquisitionType === 'RETAINED' ? (
                                <span className="ml-1.5 text-[0.625rem] bg-amber-500/15 text-amber-500 font-bold px-1 py-0.5 rounded uppercase tracking-wider">
                                  RET
                                </span>
                              ) : (
                                <span className="ml-1.5 text-[0.625rem] bg-primary/15 text-primary font-bold px-1 py-0.5 rounded uppercase tracking-wider">
                                  BUY
                                </span>
                              )}
                              {s.isOverseas && (
                                <span className="ml-1.5 text-xs text-muted-foreground" title="Overseas">
                                  ✷
                                </span>
                              )}
                            </span>
                            <RoleBadge role={s.role} />
                            <PriceTag lakh={s.price} size="sm" />
                          </li>
                        ))}
                      </ol>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ── Unsold players ────────────────────────────────────────────── */}
          <section aria-label="Unsold players">
            <SectionHeading
              eyebrow="The ones that got away"
              title="Unsold players"
              description={
                unsoldLots.length === 0
                  ? 'Every player who went under the hammer found a home.'
                  : 'No takers at the hammer — these players stay in the pool for the next auction.'
              }
            />
            {room.lots.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                No players have gone under the hammer yet.
              </p>
            ) : unsoldLots.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                A clean sweep — every lot sold.
              </p>
            ) : (
              <ul className="mt-6 flex flex-wrap gap-2">
                {unsoldLots.map((l) => (
                  <li
                    key={l.seq}
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-2.5 py-1.5 transition-colors hover:border-muted-foreground/40"
                  >
                    <PlayerAvatar name={l.playerName} role={l.role} size="sm" />
                    <span className="text-sm font-medium">{l.playerName}</span>
                    <RoleBadge role={l.role} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ── Top purchases leaderboard ─────────────────────────────────── */}
          <section aria-label="Top purchases">
            <SectionHeading
              eyebrow="Money men"
              title="Top purchases"
              description="The five heaviest cheques of the night."
            />
            {topPurchases.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                No purchases yet — the leaderboard fills up as players are sold.
              </p>
            ) : (
              <ol className="mt-6 space-y-2">
                {topPurchases.map((l, i) => {
                  const gold = i === 0
                  return (
                    <li
                      key={l.seq}
                      className={cn(
                        'row-hover flex items-center gap-3 rounded-xl border bg-card p-3.5 sm:p-4',
                        gold ? 'border-gold/50 bg-gold/10' : 'border-border'
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-lg font-display text-sm font-bold tnum',
                          gold ? 'bg-gold text-gold-foreground' : 'bg-muted text-muted-foreground'
                        )}
                        aria-label={`Rank ${i + 1}`}
                      >
                        {i + 1}
                      </span>
                      {gold && <Crown className="size-4 shrink-0 text-gold" aria-hidden="true" />}
                      <PlayerAvatar name={l.playerName} role={l.role} size="sm" />
                      <span className="min-w-0 flex-1 truncate font-medium">{l.playerName}</span>
                      {l.franchise && (
                        <span className="hidden items-center gap-1.5 sm:inline-flex">
                          <FranchiseCrest franchise={l.franchise} size="sm" />
                          <span className="text-sm text-muted-foreground">{l.franchise.shortName}</span>
                        </span>
                      )}
                      <PriceTag
                        lakh={l.price ?? 0}
                        size="md"
                        className={gold ? 'text-gold' : undefined}
                      />
                    </li>
                  )
                })}
              </ol>
            )}
          </section>

          {/* ── Match insights (analysis desk) ─────────────────────── */}
          {hasInsights && (
            <section aria-label="Match insights">
              <SectionHeading
                eyebrow="The analysis desk"
                title="Reading the night"
                description="The numbers a broadcast crew would circle — busiest paddle, the war that refused to end, the value steal and the table's tempo."
              />
              <MatchInsights data={{ busiest, longestWar, steal, tempo, reading }} />
            </section>
          )}

          <section aria-label="Auction timeline">
            <SectionHeading
              eyebrow="Ball by ball"
              title="Auction timeline"
              description={
                totalBids > 0
                  ? `Every lot in the order it went under the hammer — ${totalBids} bids in all. Tap a bid count to replay the war.`
                  : 'Every lot in the order it went under the hammer.'
              }
            />
            {lots.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                The timeline starts with the first nomination.
              </p>
            ) : (
              <div className="mt-6">
                <LotTimeline lots={lots} />
              </div>
            )}
          </section>

          <section className="pb-2">
            <div className="flex flex-col items-start gap-4 rounded-xl border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-display text-lg font-bold">Hungry for more hammer action?</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Host your own mega or mini auction — takes about two minutes to set up.
                </p>
              </div>
              <Button asChild className="shrink-0">
                <Link href="/create">
                  <Gavel className="size-4" aria-hidden="true" />
                  Host an auction
                </Link>
              </Button>
            </div>
            <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
              <ScrollText className="size-3.5 shrink-0" aria-hidden="true" />
              Results are read straight from the auction record — they stay identical after a refresh.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}

const ROLE_CHIP: Record<PlayerRole, string> = {
  BATTER: 'bg-role-bat/20 text-role-bat',
  BOWLER: 'bg-role-bowl/20 text-role-bowl',
  ALL_ROUNDER: 'bg-role-ar/20 text-role-ar',
  WICKETKEEPER: 'bg-role-wk/20 text-role-wk',
}

/** Same icon-tile language as the analysis-desk cards. */
function SummaryTile({ icon: Icon, className }: { icon: typeof Users; className?: string }) {
  return (
    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', className)}>
      <Icon className="size-4.5" aria-hidden="true" />
    </span>
  )
}

const ROLE_BAR: Record<PlayerRole, string> = {
  BATTER: 'bg-role-bat',
  BOWLER: 'bg-role-bowl',
  ALL_ROUNDER: 'bg-role-ar',
  WICKETKEEPER: 'bg-role-wk',
}

function roleBarLabel(roles: Record<PlayerRole, number>, total: number): string {
  const parts = (Object.keys(roles) as PlayerRole[])
    .filter((r) => roles[r] > 0)
    .map((r) => `${roleShortLabel(r)} ${roles[r]}`)
  return `${total} players — ${parts.join(', ')}`
}
