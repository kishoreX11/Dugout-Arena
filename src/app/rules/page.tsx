import type { Metadata } from 'next'
import {
  Ban,
  Gavel,
  Hourglass,
  Lock,
  Pause,
  ShieldCheck,
  SkipForward,
  UserRoundX,
} from 'lucide-react'
import { SiteNav } from '@/components/site-nav'
import { SiteFooter } from '@/components/site-footer'
import { SectionHeading, SampleDataNote } from '@/components/ui-bits'
import { PriceTag } from '@/components/price'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

export const metadata: Metadata = {
  title: 'Auction rules',
  description:
    'How Dugout Arena auctions work — Mega vs Mini formats, the nomination and bidding loop, soft close, purse guardrails and the rulebook glossary.',
}

const SECTIONS = [
  { id: 'basics', label: 'The basics' },
  { id: 'formats', label: 'Mega vs Mini' },
  { id: 'loop', label: 'The auction loop' },
  { id: 'guardrails', label: 'Purse guardrails' },
  { id: 'glossary', label: 'Glossary' },
  { id: 'fair-play', label: 'Fair play & data' },
]

const GLOSSARY: { term: string; def: string }[] = [
  {
    term: 'Purse',
    def: 'The play-money budget your franchise starts with. Every purchase comes out of it, and it never refills during an auction.',
  },
  {
    term: 'Base price',
    def: 'The opening value of a lot. The first legal bid is exactly the base price; everything after that climbs by the tiered increments.',
  },
  {
    term: 'Marquee',
    def: 'A headline player in the catalog — the highest-rated stars, marked with a gold star. In Mega auctions with marquee-first enabled, they come up early so the big fights happen while every purse is still full.',
  },
  {
    term: 'Overseas player',
    def: 'Any player whose nationality is not India. Squads can field only a limited number of them, so each overseas slot is a strategic spend.',
  },
  {
    term: 'Soft close',
    def: 'The anti-snipe mechanic. If a bid lands in the final seconds of the countdown, the clock resets to the extension time instead of hitting zero.',
  },
  {
    term: 'Reserve',
    def: 'The portion of your purse the engine keeps locked so you can always afford to fill your minimum squad at base price. It stops anyone from spending themselves into an incomplete team.',
  },
  {
    term: 'Lot',
    def: 'One trip to the auction block — a single player nominated, bid on, and sold (or passed). Each room numbers its lots, e.g. Lot 14 of 87.',
  },
]

const FAIR_PLAY = [
  {
    icon: Pause,
    title: 'Hosts run the room',
    body: 'Start, pause, resume, skip a lot or close the room. A paused auction freezes every clock — including the soft close.',
  },
  {
    icon: SkipForward,
    title: 'Skip is the mercy rule',
    body: 'If a lot is dragging or the phone rings, the host can skip it. A skipped lot is unsold, and that player does not come back.',
  },
  {
    icon: UserRoundX,
    title: 'Trouble at the table',
    body: 'Hosts can remove participants who abuse the room, and any participant can report a room. Reports go to moderators for review.',
  },
  {
    icon: Ban,
    title: 'No double paddles',
    body: 'One account or guest session per person per room. Bid manipulation and abusive names or chat are grounds for removal.',
  },
]

export default function RulesPage() {
  return (
    <>
      <SiteNav />
      <main id="main">
        <div className="floodlight border-b border-border/70">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
            <p className="eyebrow text-primary">The rulebook</p>
            <h1 className="mt-4 max-w-2xl font-display text-4xl font-bold tracking-tight text-balance sm:text-5xl">
              Auction rules, in plain words.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg text-pretty">
              Everything you need to hold the paddle with confidence — formats, the bidding loop,
              and how the engine keeps every purse honest.
            </p>
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="flex gap-10 xl:gap-14">
            {/* In-page anchor nav */}
            <aside className="hidden w-52 shrink-0 xl:block">
              <nav aria-label="Rules sections" className="sticky top-24 space-y-1 border-l border-border pl-4">
                <p className="eyebrow mb-3 text-muted-foreground">On this page</p>
                {SECTIONS.map((s) => (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    className="block rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    {s.label}
                  </a>
                ))}
              </nav>
            </aside>

            <article className="min-w-0 max-w-3xl flex-1 space-y-16 sm:space-y-20">
              {/* ── The basics ─────────────────────────────────────────── */}
              <section id="basics" className="scroll-mt-24 space-y-5">
                <SectionHeading eyebrow="Section 01" title="The basics" />
                <div className="space-y-4 text-[0.9375rem] leading-7 text-muted-foreground">
                  <p>
                    A Dugout Arena auction is a live, multiplayer draft. Up to eight players each claim
                    one of eight original franchises, then take turns putting players under the
                    hammer while everyone bids against each other in real time.
                  </p>
                  <p>
                    All money is <strong className="text-foreground">play money</strong>, counted in
                    lakh: <span className="tnum text-foreground">₹1 Cr = 100 L</span>. Nobody
                    spends a real rupee, and nothing of value is ever at stake — the squads
                    themselves are the trophy.
                  </p>
                  <p>
                    Every player goes under the hammer exactly{' '}
                    <strong className="text-foreground">once</strong>. If a lot closes with no
                    bids, that player is unsold and is out of the auction — there is no second
                    chance, so nominate and bid like it matters.
                  </p>
                  <p>
                    Dugout Arena declares <strong className="text-foreground">no overall winner</strong>{' '}
                    at the end. When the pool runs dry or every franchise is full, the auction
                    completes and the table compares squads, spending and steals — settling the
                    argument is your job, not ours.
                  </p>
                  <p>
                    The host is the match referee: they start the auction, pause it, skip a lot,
                    remove troublemakers or close the room. The engine does everything else —
                    timing, bid validation, purses and squads.
                  </p>
                </div>
              </section>

              {/* ── Mega vs Mini ───────────────────────────────────────── */}
              <section id="formats" className="scroll-mt-24 space-y-5">
                <SectionHeading
                  eyebrow="Section 02"
                  title="Mega vs Mini"
                  description="Two formats, one engine. Pick based on how much evening you have and how much chaos you want."
                />
                <div className="overflow-hidden rounded-xl border bg-card">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-40 font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          Rule
                        </TableHead>
                        <TableHead className="font-display text-sm font-semibold">Mega Auction</TableHead>
                        <TableHead className="font-display text-sm font-semibold">Mini Auction</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="text-muted-foreground">Purse</TableCell>
                        <TableCell>
                          <PriceTag lakh={9000} size="sm" emphasize />
                        </TableCell>
                        <TableCell>
                          <PriceTag lakh={2400} size="sm" emphasize />
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-muted-foreground">Squad size</TableCell>
                        <TableCell className="tnum">8–14 players</TableCell>
                        <TableCell className="tnum">6–8 players</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-muted-foreground">Overseas cap</TableCell>
                        <TableCell className="tnum">Max 6</TableCell>
                        <TableCell className="tnum">Max 4</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-muted-foreground">Player pool</TableCell>
                        <TableCell>Up to the full catalog (87)</TableCell>
                        <TableCell>Your call — 16 to 96</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-muted-foreground">Bid increments</TableCell>
                        <TableCell className="tnum">+₹10 L / +₹20 L / +₹50 L</TableCell>
                        <TableCell className="tnum">+₹5 L / +₹10 L / +₹25 L</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="text-muted-foreground">Pace</TableCell>
                        <TableCell className="tnum">14 s bids · 8 s extensions · 25 s nominations</TableCell>
                        <TableCell className="tnum">12 s bids · 6 s extensions · 20 s nominations</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
                <p className="text-sm leading-6 text-muted-foreground">
                  Hosts can also fine-tune most of these numbers — purse, squad limits, overseas
                  caps and timers — when creating a room, starting from either format as a preset.
                </p>
              </section>

              {/* ── The auction loop ───────────────────────────────────── */}
              <section id="loop" className="scroll-mt-24 space-y-5">
                <SectionHeading
                  eyebrow="Section 03"
                  title="The auction loop"
                  description="One lap of the loop per lot. It repeats until the pool is empty or every franchise is full."
                />
                <div className="space-y-6">
                  <div className="rounded-xl border bg-card p-5 sm:p-6">
                    <h3 className="flex items-center gap-2.5 font-display text-lg font-semibold">
                      <span className="flex size-7 items-center justify-center rounded-full bg-primary/15 text-xs font-bold tnum text-primary">
                        1
                      </span>
                      Nomination
                    </h3>
                    <p className="mt-2.5 text-[0.9375rem] leading-7 text-muted-foreground">
                      Franchises take turns nominating a player from the remaining pool — it is
                      your table&apos;s turn, so you choose who faces the hammer next. If the
                      nomination window (25 s in a Mega) times out, the engine auto-nominates for
                      you and the lot proceeds regardless. Strategy by hostage-taking is not
                      permitted.
                    </p>
                  </div>

                  <div className="rounded-xl border bg-card p-5 sm:p-6">
                    <h3 className="flex items-center gap-2.5 font-display text-lg font-semibold">
                      <span className="flex size-7 items-center justify-center rounded-full bg-primary/15 text-xs font-bold tnum text-primary">
                        2
                      </span>
                      Bidding
                    </h3>
                    <p className="mt-2.5 text-[0.9375rem] leading-7 text-muted-foreground">
                      The lot opens at its base price. Raises must clear the tiered minimum below —
                      though <strong className="text-foreground">jump bids</strong> above the
                      minimum are always allowed, for when you want to end an argument early.
                      Every bid is validated server-side against purses, squad space and caps
                      before the table sees it.
                    </p>
                    <div className="mt-4 overflow-hidden rounded-lg border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                              Current price (Mega)
                            </TableHead>
                            <TableHead className="font-condensed text-xs uppercase tracking-[0.14em] text-muted-foreground">
                              Minimum raise
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          <TableRow>
                            <TableCell className="tnum">Below ₹1 Cr</TableCell>
                            <TableCell className="tnum">+₹10 L</TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell className="tnum">₹1 Cr – ₹3 Cr</TableCell>
                            <TableCell className="tnum">+₹20 L</TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell className="tnum">Above ₹3 Cr</TableCell>
                            <TableCell className="tnum">+₹50 L</TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  <div className="rounded-xl border bg-card p-5 sm:p-6">
                    <h3 className="flex items-center gap-2.5 font-display text-lg font-semibold">
                      <span className="flex size-7 items-center justify-center rounded-full bg-primary/15 text-xs font-bold tnum text-primary">
                        3
                      </span>
                      Soft close
                    </h3>
                    <p className="mt-2.5 text-[0.9375rem] leading-7 text-muted-foreground">
                      Each lot runs on a countdown (14 s in a Mega). A bid that lands in the final
                      seconds resets the clock to the extension time (8 s) — so a lot only truly
                      ends when nobody is willing to raise again. Sniping at the death is,
                      deliberately, very hard.
                    </p>
                  </div>

                  <div className="rounded-xl border bg-card p-5 sm:p-6">
                    <h3 className="flex items-center gap-2.5 font-display text-lg font-semibold">
                      <span className="flex size-7 items-center justify-center rounded-full bg-primary/15 text-xs font-bold tnum text-primary">
                        4
                      </span>
                      Sold — or unsold
                    </h3>
                    <p className="mt-2.5 text-[0.9375rem] leading-7 text-muted-foreground">
                      When the clock hits zero, the highest bid wins: a{' '}
                      <strong className="text-gold">gold SOLD flash</strong> sweeps the room, the
                      player joins that franchise&apos;s squad, and the purse updates instantly. No
                      bids at all? The lot is{' '}
                      <strong className="text-foreground">UNSOLD</strong> and the player leaves the
                      auction for good. Then the nomination turn rotates, and the next lot begins.
                    </p>
                  </div>
                </div>
              </section>

              {/* ── Purse guardrails ───────────────────────────────────── */}
              <section id="guardrails" className="scroll-mt-24 space-y-5">
                <SectionHeading
                  eyebrow="Section 04"
                  title="Purse guardrails"
                  description="Two quiet rules that keep every auction finishable."
                />
                <div className="space-y-4 text-[0.9375rem] leading-7 text-muted-foreground">
                  <p className="flex gap-3">
                    <Lock className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      <strong className="text-foreground">The min-squad reserve.</strong> You
                      cannot spend yourself into a squad you cannot complete. Before accepting a
                      bid, the engine checks that you would still have enough left to fill your
                      remaining minimum squad slots at base price — that amount stays reserved in
                      your purse. Early on this makes you plan; late on, when your squad is nearly
                      full, the reserve melts away and you can empty the vault for one last star.
                    </span>
                  </p>
                  <p className="flex gap-3">
                    <Gavel className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      <strong className="text-foreground">The overseas cap.</strong> Each squad may
                      sign a limited number of overseas players (six in a Mega, four in a Mini).
                      Once your cap is reached, the paddle is locked for overseas lots — the engine
                      rejects the bid before it can even reach the table.
                    </span>
                  </p>
                  <p className="flex gap-3">
                    <Hourglass className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      Both guardrails exist for one reason: every franchise must be able to field a{' '}
                      <strong className="text-foreground">legal, complete squad</strong> when the
                      hammer finally rests. An auction only completes when the pool is empty or no
                      team can compete anymore — never with a team stranded short.
                    </span>
                  </p>
                </div>
              </section>

              {/* ── Glossary ───────────────────────────────────────────── */}
              <section id="glossary" className="scroll-mt-24 space-y-5">
                <SectionHeading
                  eyebrow="Section 05"
                  title="Glossary"
                  description="Seven words that make you sound like you have done this before."
                />
                <dl className="divide-y divide-border rounded-xl border bg-card px-5 sm:px-6">
                  {GLOSSARY.map((g) => (
                    <div key={g.term} className="grid gap-1.5 py-4 sm:grid-cols-[150px_1fr] sm:gap-6 sm:py-5">
                      <dt className="font-display text-sm font-semibold tracking-tight sm:text-base">{g.term}</dt>
                      <dd className="text-sm leading-6 text-muted-foreground">{g.def}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              {/* ── Fair play & data ───────────────────────────────────── */}
              <section id="fair-play" className="scroll-mt-24 space-y-5">
                <SectionHeading
                  eyebrow="Section 06"
                  title="Fair play & data"
                  description="The referee's whistle, and what our data is — and is not."
                />
                <ul className="grid gap-4 sm:grid-cols-2">
                  {FAIR_PLAY.map((f) => (
                    <li key={f.title} className="rounded-xl border bg-card p-5">
                      <div className="flex items-center gap-2.5">
                        <f.icon className="size-4.5 shrink-0 text-primary" aria-hidden="true" />
                        <h3 className="font-display text-sm font-semibold sm:text-base">{f.title}</h3>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">{f.body}</p>
                    </li>
                  ))}
                </ul>

                <div className="space-y-4 rounded-xl border border-primary/25 bg-primary/5 p-5 sm:p-6">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden="true" />
                    <h3 className="font-display text-base font-semibold">An independent game, full stop.</h3>
                  </div>
                  <p className="text-sm leading-7 text-muted-foreground">
                    Dugout Arena is an original cricket auction game. It is not affiliated with,
                    endorsed by, or connected to any cricket board, league or franchise. Every
                    player, franchise and statistic in the catalog is fictional — created for this
                    game, never scraped from the real world.
                  </p>
                  <SampleDataNote />
                </div>
              </section>
            </article>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
