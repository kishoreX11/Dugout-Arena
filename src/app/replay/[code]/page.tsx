import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Clapperboard, Gavel, SearchX, Ticket } from 'lucide-react'
import { db } from '@/lib/db'
import { ROOM_CODE_LENGTH } from '@shared/constants'
import { deriveReplayScript } from '@/lib/replay'
import { toFranchiseDTO, toPlayerDTO, toRuleProfileDTO } from '@/lib/serialize'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { EmptyState, StatusPill } from '@/components/ui-bits'
import { ShareResultsButton } from '@/components/results/share-button'
import { ReplayTheater } from '@/components/replay/replay-theater'
import { Button } from '@/components/ui/button'

export const dynamic = 'force-dynamic'

const DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

// ── metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>
}): Promise<Metadata> {
  const { code } = await params
  const room = await db.room.findUnique({
    where: { code: (code ?? '').toUpperCase().slice(0, ROOM_CODE_LENGTH) },
    select: { name: true },
  })
  if (!room) return { title: 'Replay not found' }
  return {
    title: `${room.name} — Replay`,
    description: `Run it back: every lot, paddle and hammer fall of “${room.name}”, replayed like a broadcast rerun on Dugout Arena.`,
  }
}

// ── page ─────────────────────────────────────────────────────────────────────

export default async function ReplayPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>
  searchParams: Promise<{ lot?: string }>
}) {
  const { code } = await params
  const roomCode = (code ?? '').toUpperCase().slice(0, ROOM_CODE_LENGTH)

  // Share-links may pin a starting lot: /replay/CODE?lot=3
  const sp = await searchParams
  const startAtLot = Number.parseInt(sp.lot ?? '', 10)
  const startLot = Number.isInteger(startAtLot) && startAtLot > 0 ? startAtLot : undefined

  // DB-direct (the /api/rooms/{code}/replay route is for external consumers;
  // pages never self-fetch — same convention as /players and /results).
  const room = await db.room.findUnique({
    where: { code: roomCode },
    include: {
      ruleProfile: true,
      participants: true,
      lots: {
        orderBy: [{ seq: 'asc' }],
        include: { bids: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] } },
      },
    },
  })

  if (!room) {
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

  // Franchise ids frozen on the room (ordered); players referenced by lots.
  // No Prisma relation from lot to Player — fetch rows and map by id, exactly
  // like the API route and the results page do.
  let franchiseIds: string[] = []
  try {
    const parsed = JSON.parse(room.franchiseIdsJson) as unknown
    if (Array.isArray(parsed)) franchiseIds = parsed.filter((v): v is string => typeof v === 'string')
  } catch {
    franchiseIds = []
  }
  const playerIds = [...new Set(room.lots.map((lot) => lot.playerId))]

  const [franchiseRows, playerRows] = await Promise.all([
    franchiseIds.length ? db.franchise.findMany({ where: { id: { in: franchiseIds } } }) : [],
    playerIds.length ? db.player.findMany({ where: { id: { in: playerIds } } }) : [],
  ])
  const franchisesById = Object.fromEntries(franchiseRows.map((f) => [f.id, toFranchiseDTO(f)]))
  const playersById = Object.fromEntries(playerRows.map((p) => [p.id, toPlayerDTO(p)]))

  const script = deriveReplayScript({
    room,
    lots: room.lots,
    participants: room.participants,
    playersById,
    franchisesById,
    ruleProfile: toRuleProfileDTO(room.ruleProfile),
  })

  if (script.steps.length === 0) {
    return (
      <>
        <SiteNav />
        <main id="main" className="flex-1">
          <div className="floodlight">
            <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
              <div className="rounded-xl border bg-card">
                <EmptyState
                  icon={Clapperboard}
                  title="Nothing to replay yet"
                  description={`“${room.name}” hasn't put a player under the hammer — the replay reel is empty. Jump into the room and get the auction going.`}
                  action={
                    <Button asChild>
                      <Link href={`/room/${room.code}`}>
                        Open the room
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                    </Button>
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

  return (
    <>
      <SiteNav />
      <main id="main" className="flex-1">
        {/* ── compact header band ─────────────────────────────────────────── */}
        <section className="floodlight border-b border-border/70">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
            <p className="eyebrow text-primary">Replay theater</p>
            <div className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0 space-y-3">
                <h1 className="font-display text-2xl font-bold tracking-tight text-balance sm:text-3xl lg:text-4xl">
                  {room.name}
                </h1>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={script.room.status} />
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 font-condensed text-xs font-semibold uppercase tracking-wider">
                    <Gavel className="size-3.5 text-gold" aria-hidden="true" />
                    {room.format === 'MEGA' ? 'Mega auction' : 'Mini auction'}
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
              </div>
            </div>
            <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
              Run it back — the night as it happened, paddle by paddle.
            </p>
          </div>
        </section>

        {/* ── the theater ─────────────────────────────────────────────────── */}
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
          <ReplayTheater script={script} startAtLot={startLot} roomCode={room.code} />
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
