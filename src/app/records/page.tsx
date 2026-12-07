import type { Metadata } from 'next'
import Link from 'next/link'
import { Crown, Gavel, ScrollText, Ticket } from 'lucide-react'
import { db } from '@/lib/db'
import type { FranchiseDTO, PlayerDTO, RoomStatus } from '@shared/types'
import { toFranchiseDTO, toPlayerDTO } from '@/lib/serialize'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { EmptyState, RoleBadge, SectionHeading, StatusPill } from '@/components/ui-bits'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PlayerAvatar } from '@/components/player-avatar'
import { PriceTag } from '@/components/price'
import { FadeIn } from '@/components/marketing/motion-bits'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Records',
  description:
    'The Dugout Arena hall of fame — the most expensive buys, the biggest squad spends and the busiest tables across every finished auction. Real results, straight from the hammer.',
}

// ── time windows ──────────────────────────────────────────────────────────────

const WINDOWS = [
  { key: 'all', label: 'All time', days: null },
  { key: '30d', label: 'Last 30 days', days: 30 },
  { key: '7d', label: 'Last 7 days', days: 7 },
] as const

type WindowKey = (typeof WINDOWS)[number]['key']

function parseWindow(raw: string | undefined): WindowKey {
  return raw === '7d' || raw === '30d' ? raw : 'all'
}

// ── types local to this page ─────────────────────────────────────────────────

interface RoomLite {
  id: string
  code: string
  name: string
  status: RoomStatus
  createdAt: Date
  completedAt: Date | null
  closedAt: Date | null
}

interface TopBuyRow {
  key: string
  player: PlayerDTO
  price: number
  franchise: FranchiseDTO | null
  room: RoomLite
  date: Date
}

interface ChestRow {
  key: string
  franchise: FranchiseDTO
  room: RoomLite
  total: number
  players: number
}

interface LegendRow {
  key: string
  player: PlayerDTO
  room: RoomLite
}

interface ActiveTableRow {
  room: RoomLite
  bids: number
  sold: number
  date: Date
}

// ── shared helpers ───────────────────────────────────────────────────────────

const DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** The most honest "when" for a finished room. */
function roomFinishDate(room: RoomLite): Date {
  return room.completedAt ?? room.closedAt ?? room.createdAt
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** Compact room-code chip (same identity pattern as the results page header). */
function CodeChip({ code }: { code: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border px-2 py-0.5 font-display text-[0.65rem] font-semibold tracking-[0.18em] tnum text-muted-foreground">
      <Ticket className="size-3" aria-hidden="true" />
      {code}
    </span>
  )
}

/** Room reference line: linked room name + code chip (+ optional date). */
function RoomMeta({
  room,
  date,
  className,
}: {
  room: RoomLite
  date?: Date
  className?: string
}) {
  return (
    <span
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground',
        className
      )}
    >
      <Link
        href={`/results/${room.code}`}
        className="min-w-0 truncate font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
      >
        {room.name}
      </Link>
      <CodeChip code={room.code} />
      {date && (
        <time className="tnum" dateTime={isoDate(date)}>
          {DATE_FMT.format(date)}
        </time>
      )}
    </span>
  )
}

/** Window picker — plain links so it works without client JS. */
function WindowTabs({ active }: { active: WindowKey }) {
  return (
    <nav aria-label="Record time window" className="flex flex-wrap items-center gap-1.5">
      {WINDOWS.map((w) => {
        const isActive = w.key === active
        return (
          <Link
            key={w.key}
            href={w.key === 'all' ? '/records' : `/records?window=${w.key}`}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-medium transition-all duration-200',
              isActive
                ? 'border-primary bg-primary text-primary-foreground shadow-[0_0_18px_-4px_color-mix(in_oklch,var(--primary)_55%,transparent)]'
                : 'border-border bg-muted/40 text-muted-foreground hover:border-primary/50 hover:bg-muted/70 hover:text-foreground'
            )}
          >
            {w.label}
          </Link>
        )
      })}
    </nav>
  )
}

function RecordsHeader() {
  return (
    <header className="floodlight border-b border-border/70">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
        <p className="eyebrow text-primary">The ledger</p>
        <h1 className="mt-4 max-w-2xl font-display text-4xl font-bold tracking-tight text-balance sm:text-5xl">
          Hall of fame
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
          Every finished auction, tallied in one place — the heaviest cheques, the deepest
          war chests and the loudest tables. Real hammers only, straight from the record.
        </p>
      </div>
    </header>
  )
}

// ── page ─────────────────────────────────────────────────────────────────────

export default async function RecordsPage({
  searchParams,
}: {
  searchParams: Promise<{ window?: string }>
}) {
  const sp = await searchParams
  const windowKey = parseWindow(sp.window)
  const windowDef = WINDOWS.find((w) => w.key === windowKey)!
  const cutoff = windowDef.days ? Date.now() - windowDef.days * 86_400_000 : null

  // Only rooms that actually ran — LOBBY rooms have no play history.
  const allFinishedRooms: RoomLite[] = (
    await db.room.findMany({
      where: { status: { in: ['COMPLETED', 'CLOSED'] } },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        createdAt: true,
        completedAt: true,
        closedAt: true,
      },
      orderBy: { createdAt: 'asc' },
    })
  ).map((r) => ({ ...r, status: r.status as RoomStatus }))

  // Time-window filter — a room counts when its hammer fell inside the window.
  const finishedRooms = cutoff
    ? allFinishedRooms.filter((r) => roomFinishDate(r).getTime() >= cutoff)
    : allFinishedRooms

  // ── zero-data state ────────────────────────────────────────────────────────
  if (allFinishedRooms.length === 0) {
    return (
      <>
        <SiteNav />
        <main id="main" className="flex-1">
          <RecordsHeader />
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
            <div className="rounded-xl border bg-card">
              <EmptyState
                icon={ScrollText}
                title="The ledger is empty"
                description="No auctions have finished yet — the record books open with the very first hammer. Host one and write the first line."
                action={
                  <Button asChild className="cta-glow">
                    <Link href="/create">
                      <Gavel className="size-4" aria-hidden="true" />
                      Host an auction
                    </Link>
                  </Button>
                }
              />
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    )
  }

  const roomIds = finishedRooms.map((r) => r.id)
  const roomById = new Map(finishedRooms.map((r) => [r.id, r]))

  const [lotRows, squadRows] = await Promise.all([
    db.auctionLot.findMany({
      where: { roomId: { in: roomIds } },
      select: {
        id: true,
        roomId: true,
        playerId: true,
        status: true,
        soldPrice: true,
        soldToFranchiseId: true,
        settledAt: true,
        _count: { select: { bids: true } },
      },
      orderBy: { seq: 'asc' },
    }),
    db.squadEntry.findMany({
      where: { roomId: { in: roomIds } },
      select: { roomId: true, franchiseId: true, playerId: true, price: true },
    }),
  ])

  // Players: no Prisma relation from lot/squad → Player; fetch by id and map
  // (same approach as the results page).
  const playerIds = new Set<string>([
    ...lotRows.map((l) => l.playerId),
    ...squadRows.map((s) => s.playerId),
  ])
  const playerRows = playerIds.size
    ? await db.player.findMany({ where: { id: { in: [...playerIds] } } })
    : []
  const playersById = new Map(playerRows.map((p) => [p.id, toPlayerDTO(p)]))

  // Franchises referenced by sales and squads.
  const franchiseIds = new Set<string>([
    ...lotRows.flatMap((l) => (l.soldToFranchiseId ? [l.soldToFranchiseId] : [])),
    ...squadRows.map((s) => s.franchiseId),
  ])
  const franchiseRows = franchiseIds.size
    ? await db.franchise.findMany({ where: { id: { in: [...franchiseIds] } } })
    : []
  const franchisesById = new Map(franchiseRows.map((f) => [f.id, toFranchiseDTO(f)]))

  // ── 1 · most expensive buys ────────────────────────────────────────────────
  const topBuys: TopBuyRow[] = []
  for (const l of lotRows) {
    if (l.status !== 'SOLD' || l.soldPrice === null || l.soldToFranchiseId === null) continue
    const player = playersById.get(l.playerId)
    const room = roomById.get(l.roomId)
    if (!player || !room) continue
    topBuys.push({
      key: l.id,
      player,
      price: l.soldPrice,
      franchise: franchisesById.get(l.soldToFranchiseId) ?? null,
      room,
      date: l.settledAt ?? roomFinishDate(room),
    })
  }
  topBuys.sort((a, b) => b.price - a.price || a.date.getTime() - b.date.getTime())
  const topTenBuys = topBuys.slice(0, 10)

  // ── 2 · biggest war chests (squad spend per room + franchise) ──────────────
  const chestAgg = new Map<
    string,
    { roomId: string; franchiseId: string; total: number; players: number }
  >()
  for (const s of squadRows) {
    const key = `${s.roomId}|${s.franchiseId}`
    const cur =
      chestAgg.get(key) ?? { roomId: s.roomId, franchiseId: s.franchiseId, total: 0, players: 0 }
    cur.total += s.price
    cur.players += 1
    chestAgg.set(key, cur)
  }
  const warChests: ChestRow[] = []
  for (const c of chestAgg.values()) {
    const franchise = franchisesById.get(c.franchiseId)
    const room = roomById.get(c.roomId)
    if (!franchise || !room) continue
    warChests.push({
      key: `${c.roomId}|${c.franchiseId}`,
      franchise,
      room,
      total: c.total,
      players: c.players,
    })
  }
  warChests.sort(
    (a, b) =>
      b.total - a.total || b.players - a.players || a.franchise.name.localeCompare(b.franchise.name)
  )
  const topChests = warChests.slice(0, 10)
  const maxChest = topChests[0]?.total ?? 0

  // ── 3 · hammer highlights totals ───────────────────────────────────────────
  const roomsFinished = finishedRooms.length
  const playersSold = lotRows.filter((l) => l.status === 'SOLD').length
  const totalMoney = lotRows
    .filter((l) => l.status === 'SOLD')
    .reduce((sum, l) => sum + (l.soldPrice ?? 0), 0)

  // ── 4 · unsold legends (highest base unsold anywhere, deduped per player) ──
  const unsoldByPlayer = new Map<
    string,
    { player: PlayerDTO; roomId: string; settledAt: Date | null }
  >()
  for (const l of lotRows) {
    if (l.status !== 'UNSOLD') continue
    const player = playersById.get(l.playerId)
    if (!player) continue
    const cur = unsoldByPlayer.get(l.playerId)
    if (!cur || (l.settledAt?.getTime() ?? 0) > (cur.settledAt?.getTime() ?? 0)) {
      unsoldByPlayer.set(l.playerId, { player, roomId: l.roomId, settledAt: l.settledAt })
    }
  }
  const unsoldLegends: LegendRow[] = []
  for (const u of unsoldByPlayer.values()) {
    const room = roomById.get(u.roomId)
    if (!room) continue
    unsoldLegends.push({ key: u.player.id, player: u.player, room })
  }
  unsoldLegends.sort(
    (a, b) =>
      b.player.basePrice - a.player.basePrice ||
      b.player.rating - a.player.rating ||
      a.player.name.localeCompare(b.player.name)
  )
  const topLegends = unsoldLegends.slice(0, 5)

  // ── 5 · most active tables (rooms ranked by bids placed) ───────────────────
  const roomStats = new Map<string, { bids: number; sold: number }>()
  for (const l of lotRows) {
    const s = roomStats.get(l.roomId) ?? { bids: 0, sold: 0 }
    s.bids += l._count.bids
    if (l.status === 'SOLD') s.sold += 1
    roomStats.set(l.roomId, s)
  }
  const activeTables: ActiveTableRow[] = finishedRooms
    .map((room) => {
      const stats = roomStats.get(room.id) ?? { bids: 0, sold: 0 }
      return { room, bids: stats.bids, sold: stats.sold, date: roomFinishDate(room) }
    })
    .filter((t) => t.bids > 0)
    .sort((a, b) => b.bids - a.bids || b.sold - a.sold || a.room.name.localeCompare(b.room.name))
    .slice(0, 5)

  // ── render ─────────────────────────────────────────────────────────────────
  return (
    <>
      <SiteNav />
      <main id="main" className="flex-1">
        <RecordsHeader />
        <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6 sm:py-14 sm:space-y-16">
          {/* ── window filter ───────────────────────────────────────────── */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-5">
            <p className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
              {windowDef.days
                ? `Hammers from the last ${windowDef.days} days`
                : 'Every hammer on the books'}
            </p>
            <WindowTabs active={windowKey} />
          </div>

          {finishedRooms.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
              No finished auctions in this window — widen the lens or host the next one.
            </p>
          ) : (
            <>
          {/* ── 1 · The most expensive buys ──────────────────────────────── */}
          <FadeIn>
            <section aria-label="Most expensive buys">
              <SectionHeading
                eyebrow="Under the hammer"
                title="The most expensive buys"
                description="The heaviest cheques ever written at a Dugout Arena table — one row per hammer, ranked across every finished room."
              />
              {topTenBuys.length === 0 ? (
                <p className="mt-6 rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                  No cheques on the record yet — the first sale will lead this list.
                </p>
              ) : (
                <ol className="mt-6 max-h-[38rem] space-y-2 overflow-y-auto pr-1 scroll-thin">
                  {topTenBuys.map((row, i) => {
                    const gold = i === 0
                    return (
                      <li
                        key={row.key}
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
                        <PlayerAvatar
                          name={row.player.name}
                          role={row.player.role}
                          marquee={row.player.isMarquee}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="flex min-w-0 items-center gap-2">
                            <span className="truncate text-sm font-medium">{row.player.name}</span>
                            <RoleBadge role={row.player.role} className="shrink-0" />
                          </p>
                          <RoomMeta room={row.room} date={row.date} className="mt-1" />
                        </div>
                        {row.franchise && (
                          <span
                            className="inline-flex shrink-0 items-center gap-1.5"
                            title={`Bought by ${row.franchise.name}`}
                          >
                            <FranchiseCrest franchise={row.franchise} size="sm" />
                            <span className="hidden max-w-36 truncate text-sm text-muted-foreground md:inline">
                              {row.franchise.name}
                            </span>
                          </span>
                        )}
                        <PriceTag
                          lakh={row.price}
                          size="md"
                          className={gold ? 'text-gold' : undefined}
                        />
                      </li>
                    )
                  })}
                </ol>
              )}
            </section>
          </FadeIn>

          {/* ── 2 · Biggest war chests spent ──────────────────────────────── */}
          <FadeIn>
            <section aria-label="Biggest war chests spent">
              <SectionHeading
                eyebrow="Empty the vault"
                title="Biggest war chests spent"
                description="Total squad spend per room, per owner — the franchises that meant business at every table."
              />
              {topChests.length === 0 ? (
                <p className="mt-6 rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                  No war chests opened yet — squads fill up as players are sold.
                </p>
              ) : (
                <ul className="mt-6 grid gap-4 md:grid-cols-2">
                  {topChests.map((row) => (
                    <li key={row.key} className="row-hover flex flex-col rounded-xl border bg-card p-4 sm:p-6">
                      <div className="flex items-center gap-3">
                        <FranchiseCrest franchise={row.franchise} size="lg" />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-display text-lg font-bold leading-tight">
                            {row.franchise.name}
                          </h3>
                          <RoomMeta room={row.room} className="mt-1" />
                        </div>
                        <PriceTag lakh={row.total} size="lg" className="shrink-0" />
                      </div>
                      <div className="mt-4">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                            Squad spend
                          </span>
                          <span className="text-xs text-muted-foreground tnum">
                            {row.players} {row.players === 1 ? 'player' : 'players'}
                          </span>
                        </div>
                        <div
                          className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
                          role="meter"
                          aria-valuemin={0}
                          aria-valuemax={maxChest}
                          aria-valuenow={row.total}
                          aria-label={`${row.franchise.name} squad spend in ${row.room.name}`}
                        >
                          <div
                            className="h-full rounded-full bg-gold"
                            style={{
                              width: `${Math.min(100, maxChest === 0 ? 0 : (row.total / maxChest) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </FadeIn>

          {/* ── 3 · Hammer highlights ────────────────────────────────────── */}
          <FadeIn>
            <section aria-label="Hammer highlights">
              <SectionHeading
                eyebrow="At a glance"
                title="Hammer highlights"
                description={
                  windowDef.days
                    ? `The totals across finished rooms in the last ${windowDef.days} days.`
                    : 'The all-time totals across every finished room.'
                }
              />
              <dl className="mt-6 grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border bg-card p-4 sm:p-6">
                  <dt className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    Rooms finished
                  </dt>
                  <dd className="mt-2 font-display text-3xl font-bold tnum sm:text-4xl">
                    {roomsFinished}
                  </dd>
                  <p className="mt-1 text-xs text-muted-foreground">completed or closed auctions</p>
                </div>
                <div className="rounded-xl border bg-card p-4 sm:p-6">
                  <dt className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    Players sold
                  </dt>
                  <dd className="mt-2 font-display text-3xl font-bold tnum sm:text-4xl">
                    {playersSold}
                  </dd>
                  <p className="mt-1 text-xs text-muted-foreground">hammers that found a buyer</p>
                </div>
                <div className="rounded-xl border bg-card p-4 sm:p-6">
                  <dt className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    Money spent
                  </dt>
                  <dd className="mt-2">
                    <PriceTag lakh={totalMoney} size="xl" />
                  </dd>
                  <p className="mt-1 text-xs text-muted-foreground">play money across every sale</p>
                </div>
              </dl>
            </section>
          </FadeIn>

          {/* ── 4 · Unsold legends ───────────────────────────────────────── */}
          <FadeIn>
            <section aria-label="Unsold legends">
              <SectionHeading
                eyebrow="No takers"
                title="Unsold legends"
                description="The biggest names that never found a home at any hammer — ranked by the base prices they carried."
              />
              {topLegends.length === 0 ? (
                <p className="mt-6 rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                  Every player found a home — no unsold legends yet.
                </p>
              ) : (
                <ul className="mt-6 divide-y divide-border/70 overflow-hidden rounded-xl border bg-card">
                  {topLegends.map((row) => (
                    <li key={row.key} className="flex items-center gap-3 px-4 py-3">
                      <PlayerAvatar
                        name={row.player.name}
                        role={row.player.role}
                        marquee={row.player.isMarquee}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-sm font-medium">{row.player.name}</span>
                          <RoleBadge role={row.player.role} className="shrink-0" />
                        </p>
                        <RoomMeta room={row.room} className="mt-0.5" />
                      </div>
                      <span className="shrink-0 text-right">
                        <span className="block font-condensed text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
                          Base
                        </span>
                        <PriceTag
                          lakh={row.player.basePrice}
                          size="sm"
                          className="text-muted-foreground"
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </FadeIn>

          {/* ── 5 · Most active tables ───────────────────────────────────── */}
          {activeTables.length > 0 && (
            <FadeIn>
              <section aria-label="Most active tables">
                <SectionHeading
                  eyebrow="Loud tables"
                  title="Most active tables"
                  description="Rooms ranked by the number of bids that hit the board."
                />
                <ol className="mt-6 space-y-2">
                  {activeTables.map((t) => (
                    <li
                      key={t.room.id}
                      className="ticket-edge row-hover flex items-center gap-3 rounded-xl border border-border bg-card p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link
                            href={`/results/${t.room.code}`}
                            className="min-w-0 truncate font-display text-base font-semibold underline-offset-4 transition-colors hover:text-primary hover:underline"
                          >
                            {t.room.name}
                          </Link>
                          <StatusPill status={t.room.status} className="shrink-0" />
                        </div>
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          <CodeChip code={t.room.code} />
                          <time className="tnum" dateTime={isoDate(t.date)}>
                            {DATE_FMT.format(t.date)}
                          </time>
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-display text-2xl font-bold tnum">{t.bids}</p>
                        <p className="text-xs text-muted-foreground tnum">
                          {t.bids === 1 ? 'bid' : 'bids'} · {t.sold} {t.sold === 1 ? 'sale' : 'sales'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            </FadeIn>
          )}

          <FadeIn>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ScrollText className="size-3.5 shrink-0" aria-hidden="true" />
              Every figure on this page is read straight from finished auction records — play
              money, real hammers, nothing invented.
            </p>
          </FadeIn>
            </>
          )}
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
