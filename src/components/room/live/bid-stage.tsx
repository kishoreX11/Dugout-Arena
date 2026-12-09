'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Ban, Eye, Gavel, Globe2, Hand, Hourglass, Loader2, PauseCircle, TrendingUp, Trophy, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import type { BidAck, FranchiseDTO, ParticipantDTO, PlayerDTO, RoomSnapshotDTO, RuntimeDTO, TeamStateDTO } from '@shared/types'
import { checkBidLegality, formatPrice, nextBidAmount } from '@shared/rules'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PriceTag } from '@/components/price'
import { Button } from '@/components/ui/button'
import { LiveCountdownRing } from './countdown-ring'
import { useAuctionUrgency } from './countdown'
import { SoldCelebration } from './sold-celebration'

export function BidStage({
  runtime,
  snapshot,
  serverOffset,
  soundOn,
  onBid,
  onOpenNomination,
}: {
  runtime: RuntimeDTO
  snapshot: RoomSnapshotDTO
  serverOffset: number
  soundOn: boolean
  onBid: (lotId: string, amount: number, idempotencyKey: string) => Promise<BidAck>
  onOpenNomination?: () => void
}) {
  const { room } = snapshot
  const rule = room.ruleProfile
  const { participants, franchises, teams, myParticipantId } = snapshot
  const me = participants.find((p) => p.id === myParticipantId) ?? null
  const myTeam = teams.find((t) => t.franchiseId === me?.franchiseId) ?? null
  const isSpectator = !me?.franchiseId
  const isHost = me?.id === room.hostParticipantId

  const playerById = useMemo(() => new Map(snapshot.poolPlayers.map((p) => [p.id, p])), [snapshot.poolPlayers])
  const franchiseById = useMemo(() => new Map(franchises.map((f) => [f.id, f])), [franchises])
  const participantById = useMemo(() => new Map(participants.map((p) => [p.id, p])), [participants])
  const remainingPlayers = useMemo(
    () => snapshot.remainingPlayerIds.map((id) => playerById.get(id)).filter((p): p is PlayerDTO => !!p),
    [snapshot.remainingPlayerIds, playerById]
  )

  const player = runtime.player
  const currentBid = runtime.currentBid
  const highFranchise = currentBid ? franchiseById.get(currentBid.franchiseId) : null
  const highParticipant = currentBid ? participantById.get(currentBid.participantId) : null
  const isMyHighBid = !!currentBid && currentBid.participantId === myParticipantId

  // ── countdowns (urgency only — ring animates itself via rAF) ───────────────
  const paused = runtime.roomStatus === 'PAUSED'
  const bidWindowMs = rule.bidSeconds * 1000
  const bidUrgency = useAuctionUrgency(runtime.deadlineAt, bidWindowMs, serverOffset, paused)

  // ── bid legality (client mirror of the server check) ──────────────────────
  const cheapestEligibleBase = useMemo(() => {
    let min = Number.POSITIVE_INFINITY
    for (const p of remainingPlayers) {
      const blocked = p.isOverseas && myTeam && myTeam.overseasCount >= rule.maxOverseas
      if (!blocked) min = Math.min(min, p.basePrice)
    }
    return Number.isFinite(min) ? min : 0
  }, [remainingPlayers, myTeam, rule.maxOverseas])

  const nextBid = runtime.nextBidAmount ?? (player ? player.basePrice : null)
  const legality =
    player && myTeam && runtime.phase === 'BIDDING'
      ? checkBidLegality({
          rule,
          team: myTeam,
          basePrice: player.basePrice,
          currentBidAmount: currentBid?.amount ?? null,
          currentHighFranchiseId: currentBid?.franchiseId ?? null,
          playerIsOverseas: player.isOverseas,
          amount: nextBid ?? 0,
          cheapestRemainingBasePrice: cheapestEligibleBase,
        })
      : 'NO_CONTEXT'

  const quickRaises = useMemo(() => {
    if (nextBid == null) return []
    const step = nextBidAmount(player?.basePrice ?? 0, nextBid, rule.bidTiers) - nextBid
    return [
      { label: `Bid ${formatPrice(nextBid)}`, amount: nextBid },
      { label: `+ ${formatPrice(step)}`, amount: nextBid + step },
      { label: `+ ${formatPrice(step * 2)}`, amount: nextBid + step * 2 },
    ]
  }, [nextBid, player, rule.bidTiers])

  // ── paddles alive: which franchises can still legally answer the next bid.
  // Pure strategy read on the war — mirrors the server's own legality math per
  // team (purse, reserve, squad space, overseas cap), so it never guesses.
  const paddles = useMemo(() => {
    if (runtime.phase !== 'BIDDING' || !player || nextBid == null || !currentBid) return null
    const contenders = snapshot.teams.filter((t) => t.franchiseId !== currentBid.franchiseId)
    if (contenders.length === 0) return null
    const alive: FranchiseDTO[] = []
    for (const team of contenders) {
      let cheapest = Number.POSITIVE_INFINITY
      for (const p of remainingPlayers) {
        const blocked = p.isOverseas && team.overseasCount >= rule.maxOverseas
        if (!blocked) cheapest = Math.min(cheapest, p.basePrice)
      }
      const verdict = checkBidLegality({
        rule,
        team,
        basePrice: player.basePrice,
        currentBidAmount: currentBid.amount,
        currentHighFranchiseId: currentBid.franchiseId,
        playerIsOverseas: player.isOverseas,
        amount: nextBid,
        cheapestRemainingBasePrice: Number.isFinite(cheapest) ? cheapest : 0,
      })
      if (verdict === null) {
        const f = franchiseById.get(team.franchiseId)
        if (f) alive.push(f)
      }
    }
    return { alive, total: contenders.length }
  }, [runtime.phase, player, nextBid, currentBid, snapshot.teams, remainingPlayers, rule, franchiseById])

  const [pendingAmount, setPendingAmount] = useState<number | null>(null)
  const [showBidSpinner, setShowBidSpinner] = useState(false)
  const pendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    // As soon as the authoritative bid arrives over WebSocket, clear pending state immediately.
    if (pendingAmount !== null && currentBid && currentBid.amount >= pendingAmount) {
      if (pendingTimerRef.current) clearTimeout(pendingTimerRef.current)
      pendingTimerRef.current = null
      setPendingAmount(null)
      setShowBidSpinner(false)
    }
  }, [currentBid, pendingAmount])

  // ── price-move pulse: when the legal bid jumps (an opponent raised), pop the
  // CTA so the eye lands on the new number. One-shot per change; respects
  // reduced motion.
  const reduceMotion = useReducedMotion()
  const [pulse, setPulse] = useState(0)
  const lastNextBid = useRef<number | null>(null)
  useEffect(() => {
    if (nextBid == null) {
      lastNextBid.current = null
      return
    }
    if (lastNextBid.current != null && nextBid !== lastNextBid.current && !reduceMotion) {
      setPulse((p) => p + 1)
    }
    lastNextBid.current = nextBid
  }, [nextBid, reduceMotion])

  const placeBid = useCallback(
    async (amount: number) => {
      if (!runtime.lot) return
      const key = (globalThis.crypto?.randomUUID?.() ?? `bid-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)
      setPendingAmount(amount)
      if (pendingTimerRef.current) clearTimeout(pendingTimerRef.current)
      // Avoid flashing a loading spinner on instant bids; only show if network stalls >220ms.
      pendingTimerRef.current = setTimeout(() => setShowBidSpinner(true), 220)
      const ack = await onBid(runtime.lot.id, amount, key)
      if (pendingTimerRef.current) clearTimeout(pendingTimerRef.current)
      pendingTimerRef.current = null
      setShowBidSpinner(false)
      setPendingAmount(null)
      if (ack.ok && ack.accepted) {
        if (!ack.duplicate && soundOn) void import('@/lib/sounds').then((m) => m.sounds.bidAccepted())
      } else if (!ack.ok) {
        toast.error(ack.error?.message ?? 'Bid rejected')
      }
    },
    [runtime.lot, onBid, soundOn]
  )

  // sold/unsold sounds
  const lastPhase = useRef<string | null>(null)
  useEffect(() => {
    if (lastPhase.current !== runtime.phase) {
      if (soundOn && (runtime.phase === 'SOLD_FLASH' || runtime.phase === 'UNSOLD_FLASH')) {
        void import('@/lib/sounds').then((m) => (runtime.phase === 'SOLD_FLASH' ? m.sounds.sold() : m.sounds.unsold()))
      }
      lastPhase.current = runtime.phase
    }
  }, [runtime.phase, soundOn])

  // my-turn sound
  const lastNominator = useRef<string | null>(null)
  useEffect(() => {
    if (runtime.nominatorParticipantId === myParticipantId && lastNominator.current !== myParticipantId && soundOn) {
      void import('@/lib/sounds').then((m) => m.sounds.myTurn())
    }
    lastNominator.current = runtime.nominatorParticipantId
  }, [runtime.nominatorParticipantId, myParticipantId, soundOn])

  // ═══ render ════════════════════════════════════════════════════════════════
  return (
    <section
      aria-label="Bidding"
      className={cn(
        'relative rounded-2xl border bg-card overflow-hidden transition-colors duration-300',
        runtime.phase === 'BIDDING' && bidUrgency.urgency === 'critical' && 'hammer-critical'
      )}
    >
      <div className="p-5 sm:p-6">
        {/* ── SOLD / UNSOLD flash ─────────────────────────────────────── */}
        <AnimatePresence mode="wait">
          {runtime.phase === 'SOLD_FLASH' && runtime.lot && (() => {
            const soldFranchise = runtime.lastSoldToFranchiseId
              ? franchiseById.get(runtime.lastSoldToFranchiseId)
              : undefined
            return (
              <motion.div
                key={`sold-${runtime.lot.id}`}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="rounded-xl border border-gold/50 bg-gold/10 px-5 py-7 sm:px-6 sm:py-8 text-center relative overflow-hidden"
                style={
                  soldFranchise
                    ? {
                        boxShadow: `0 0 42px -12px ${soldFranchise.primaryColor}55, inset 0 1px 0 ${soldFranchise.primaryColor}35`,
                      }
                    : undefined
                }
                role="status"
              >
                {/* Stadium blast confetti + shockwave */}
                <SoldCelebration
                  primaryColor={soldFranchise?.primaryColor}
                  secondaryColor={soldFranchise?.secondaryColor}
                />
                {/* one gold shine sweep — the trophy-polish moment */}
                <span className="sold-shine" aria-hidden="true" />
                <motion.p
                  initial={reduceMotion ? false : { scale: 1.35, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                  className="relative font-display font-bold text-4xl sm:text-5xl tracking-tight text-gold shimmer bg-clip-text"
                >
                  SOLD!
                </motion.p>
                {player && (
                  <motion.p
                    initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1, duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="relative mt-2 font-display text-xl font-semibold"
                  >
                    {player.name}
                    <span className="text-muted-foreground font-normal"> goes to </span>
                    {soldFranchise?.name ?? '—'}
                  </motion.p>
                )}
                <div className="relative mt-3.5 flex items-center justify-center gap-2.5">
                  {soldFranchise && (
                    <motion.span
                      initial={reduceMotion ? false : { opacity: 0, scale: 0.5 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.16, type: 'spring', stiffness: 450, damping: 22 }}
                      className="inline-flex"
                    >
                      <FranchiseCrest franchise={soldFranchise} size="md" />
                    </motion.span>
                  )}
                  <motion.span
                    initial={reduceMotion ? false : { opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.22, type: 'spring', stiffness: 400, damping: 24 }}
                    className="inline-flex"
                  >
                    <PriceTag lakh={runtime.lastSoldPrice ?? 0} size="xl" emphasize />
                  </motion.span>
                </div>
              </motion.div>
            )
          })()}

          {runtime.phase === 'UNSOLD_FLASH' && runtime.lot && (
            <motion.div
              key="unsold"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="rounded-xl border bg-muted/40 p-5 sm:p-6 text-center"
              role="status"
            >
              <p className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-muted-foreground">UNSOLD</p>
              {player && (
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {player.name} leaves the arena — no hammer, no deal.
                </p>
              )}
            </motion.div>
          )}

          {/* ── automatic player selection / next player ─────────────── */}
          {(runtime.phase === 'NEXT_PLAYER' || runtime.phase === 'PLAYER_SELECTION') && (
            <motion.div
              key="player-selection"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-3 py-6 text-center"
            >
              <div className="flex items-center gap-2 text-primary font-display font-semibold text-lg animate-pulse">
                <Loader2 className="size-5 animate-spin" />
                <span>Selecting next player…</span>
              </div>
              {runtime.activeSet && (
                <p className="text-xs text-muted-foreground">
                  Active Set: <span className="text-foreground font-medium">{runtime.activeSet.name}</span>
                </p>
              )}
            </motion.div>
          )}

          {/* ── active bidding ────────────────────────────────────────── */}
          {(runtime.phase === 'BIDDING' || runtime.phase === 'BIDDING_ACTIVE') && (
            <motion.div
              key="bidding"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center"
            >
              <div className="min-w-0 text-center md:text-left" aria-live="polite">
                <p className="eyebrow text-muted-foreground">
                  {currentBid ? 'Current bid' : 'Opening price'}
                </p>
                <div className="mt-1 flex flex-wrap items-baseline justify-center md:justify-start gap-x-4 gap-y-1">
                  <motion.span
                    key={currentBid?.amount ?? player?.basePrice ?? 0}
                    initial={reduceMotion ? false : { opacity: 0.7, y: 5, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 480, damping: 32 }}
                    className="inline-flex"
                  >
                    <PriceTag lakh={currentBid?.amount ?? player?.basePrice ?? 0} size="display" emphasize />
                  </motion.span>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {currentBid && (
                      <motion.span
                        key={`${currentBid.franchiseId}-${currentBid.amount}`}
                        initial={reduceMotion ? false : { opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={reduceMotion ? undefined : { opacity: 0, x: 6 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="inline-flex items-center gap-1.5 text-sm"
                      >
                        {highFranchise && <FranchiseCrest franchise={highFranchise} size="sm" />}
                        <span className="font-medium">{highParticipant?.displayName ?? '—'}</span>
                        {isMyHighBid && <span className="text-primary font-semibold">· you lead!</span>}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                {currentBid && (
                  <p
                    className={cn(
                      'mt-1.5 text-xs text-muted-foreground tnum transition-colors duration-200',
                      bidUrgency.urgency === 'critical' && 'hammer-hint-critical'
                    )}
                  >
                    next valid bid {formatPrice(runtime.nextBidAmount ?? 0)}
                    {bidUrgency.urgency === 'critical' && (bidUrgency.goingTwice ? ' — going twice…' : ' — going once…')}
                  </p>
                )}

                {/* paddles alive — who can still answer (strategy read on the war) */}
                {paddles && nextBid != null && (
                  <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <UsersRound className="size-3.5 shrink-0" aria-hidden="true" />
                    {paddles.alive.length === 0 ? (
                      <span>
                        The table is silent — no paddle can answer {formatPrice(nextBid)}.
                      </span>
                    ) : (
                      <>
                        <span className="tnum font-semibold text-foreground">{paddles.alive.length}</span>
                        <span>
                          of <span className="tnum">{paddles.total}</span> rival paddles can still answer
                          {formatPrice(nextBid)} —
                        </span>
                        <span className="inline-flex items-center gap-1" aria-hidden="true">
                          {paddles.alive.map((f) => (
                            <FranchiseCrest key={f.id} franchise={f} size="xs" />
                          ))}
                        </span>
                        <span className="sr-only">
                          {paddles.alive.map((f) => f.shortName).join(', ')} still in.
                        </span>
                      </>
                    )}
                  </p>
                )}

                {/* bid controls */}
                <div className="mt-5">
                  {isSpectator ? (
                    <div className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-2.5 text-sm text-muted-foreground">
                      <Eye className="size-4" /> Watching — spectators don't hold a paddle
                    </div>
                  ) : !myTeam ? (
                    <div className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-2.5 text-sm text-muted-foreground">
                      <Hand className="size-4" /> Claim a franchise in the lobby to bid
                    </div>
                  ) : legality === 'OWN_BID' ? (
                    <div className="inline-flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm font-medium text-primary">
                      <Trophy className="size-4" /> Highest bidder — the room must catch you
                    </div>
                  ) : legality ? (
                    <BidBlockedReason code={legality} />
                  ) : (
                    <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                      <motion.div
                        key={pulse}
                        initial={reduceMotion ? false : { scale: 0.94 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className="sm:flex-1"
                      >
                        <Button
                          size="lg"
                          disabled={pendingAmount !== null}
                          onClick={() => nextBid != null && void placeBid(nextBid)}
                          className="h-14 w-full px-8 font-display text-lg font-bold font-condensed uppercase tracking-wider"
                          aria-label={`Bid ${formatPrice(nextBid ?? 0)}`}
                        >
                          {showBidSpinner && pendingAmount === nextBid ? (
                            <Loader2 className="size-5 animate-spin" />
                          ) : (
                            <Gavel className="size-5" />
                          )}
                          Bid {formatPrice(nextBid ?? 0)}
                        </Button>
                      </motion.div>
                      <div className="flex gap-1.5" role="group" aria-label="Quick raise amounts">
                        {quickRaises.slice(1).map((q) => (
                          <Button
                            key={q.amount}
                            variant="outline"
                            disabled={pendingAmount !== null || legality !== null}
                            onClick={() => void placeBid(q.amount)}
                            className="h-14 px-3.5 font-display font-semibold"
                            aria-label={`Raise to ${formatPrice(q.amount)}`}
                          >
                            <TrendingUp className="size-3.5 text-primary" />
                            {q.label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex md:flex-col items-center gap-3 justify-center">
                <LiveCountdownRing
                  deadlineAt={runtime.deadlineAt}
                  windowMs={bidWindowMs}
                  serverOffset={serverOffset}
                  paused={paused}
                  lotId={runtime.lot?.id}
                  bidSeq={snapshot.bids.length}
                  extensionSeconds={rule.extensionSeconds}
                  soundOn={soundOn && runtime.phase === 'BIDDING'}
                  size={110}
                  label="hammer"
                />
              </div>
            </motion.div>
          )}

          {runtime.phase === 'COMPLETED' && (
            <motion.div key="completed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-8 text-center">
              <Trophy className="mx-auto size-10 text-gold" />
              <p className="mt-3 font-display text-2xl font-bold">Auction complete</p>
              <p className="text-sm text-muted-foreground mt-1">The squads are in — compare them on the results page.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* paused veil */}
      <AnimatePresence>
        {paused && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-10 grid place-items-center rounded-2xl bg-background/85 backdrop-blur-[2px]"
            role="status"
          >
            <div className="text-center">
              <PauseCircle className="mx-auto size-9 text-gold" />
              <p className="mt-2 font-display text-lg font-semibold">Auction paused</p>
              <p className="text-xs text-muted-foreground mt-0.5">The host has stopped the clock</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

function BidBlockedReason({ code }: { code: string }) {
  const map: Record<string, { icon: typeof Ban; text: string }> = {
    BELOW_BASE_PRICE: { icon: Ban, text: 'Bid cannot be below player’s base price' },
    INVALID_INCREMENT: { icon: Ban, text: 'Bid must match the increment bracket' },
    INVALID_AMOUNT: { icon: Ban, text: 'Invalid bid amount' },
    TOO_LOW: { icon: Ban, text: 'Bid is too low — match the current ladder' },
    SQUAD_FULL: { icon: Ban, text: 'Your squad is full — no more bids' },
    OVERSEAS_CAP: { icon: Globe2, text: 'Overseas cap reached for this player' },
    PURSE: { icon: Ban, text: 'Your purse can’t cover this bid' },
    RESERVE: { icon: Ban, text: 'You must keep reserve for your minimum squad' },
  }
  const entry = map[code] ?? { icon: Ban, text: 'You can’t bid right now' }
  const Icon = entry.icon
  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-2.5 text-sm text-muted-foreground">
      <Icon className="size-4 shrink-0" /> {entry.text}
    </div>
  )
}
