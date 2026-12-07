'use client'

import { memo, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown, Crown, Eye, ShieldCheck, Wallet } from 'lucide-react'
import type { FranchiseDTO, ParticipantDTO, PlayerDTO, PlayerRole, RoomSnapshotDTO, SquadEntryDTO } from '@shared/types'
import { formatPriceCompact, roleLabel } from '@shared/rules'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PlayerAvatar } from '@/components/player-avatar'
import { RoleBadge } from '@/components/ui-bits'
import { PriceTag } from '@/components/price'
import { cn } from '@/lib/utils'

/**
 * Right rail: my franchise card (purse meter + squad) and the rival teams list.
 */
export const TeamsRail = memo(function TeamsRail({ snapshot }: { snapshot: RoomSnapshotDTO }) {
  const reduceMotion = useReducedMotion()
  const { participants, franchises, teams, myParticipantId, room, runtime } = snapshot
  const rule = room.ruleProfile
  const franchiseById = useMemo(() => new Map(franchises.map((f) => [f.id, f])), [franchises])
  const playerById = useMemo(() => new Map(snapshot.poolPlayers.map((p) => [p.id, p])), [snapshot.poolPlayers])
  // Franchises whose owner is connected right now (live presence).
  const onlineFranchises = useMemo(
    () => new Set((snapshot.presence?.online ?? []).map((o) => o.franchiseId).filter((f): f is string => !!f)),
    [snapshot.presence],
  )

  const me = participants.find((p) => p.id === myParticipantId) ?? null
  const myTeam = me?.franchiseId ? teams.find((t) => t.franchiseId === me.franchiseId) : null
  const others = teams.filter((t) => t.franchiseId !== me?.franchiseId)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())

  const anyRivalHasPlayers = others.some((t) => t.squad.length > 0)
  const allOthersExpanded = others.length > 0 && others.every((t) => expandedIds.has(t.franchiseId))

  function toggleTeam(franchiseId: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(franchiseId)) next.delete(franchiseId)
      else next.add(franchiseId)
      return next
    })
  }

  function toggleAllOthers() {
    if (allOthersExpanded) {
      setExpandedIds(new Set())
    } else {
      setExpandedIds(new Set(others.map((t) => t.franchiseId)))
    }
  }

  return (
    <div className="space-y-4">
      {/* ── my team ─────────────────────────────────────────────────── */}
      {myTeam && me ? (
        <section aria-label="My team" className="rounded-2xl border border-primary/30 bg-card overflow-hidden">
          <div className="floodlight p-4">
            <div className="flex items-center gap-3">
              <FranchiseCrest franchise={franchiseById.get(myTeam.franchiseId) ?? franchises[0]} size="lg" />
              <div className="min-w-0">
                <p className="eyebrow text-primary">Your franchise</p>
                <p className="font-display font-bold text-lg leading-tight truncate">
                  {franchiseById.get(myTeam.franchiseId)?.name}
                </p>
              </div>
              <ShieldCheck className="ml-auto size-5 text-primary shrink-0" aria-hidden="true" />
            </div>

            <div className="mt-4">
              <div className="flex items-baseline justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Wallet className="size-3.5" /> Purse left
                </span>
                <motion.span
                  key={myTeam.purseRemaining}
                  initial={reduceMotion ? false : { opacity: 0.65, y: -3 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex"
                >
                  <PriceTag lakh={myTeam.purseRemaining} size="lg" emphasize />
                </motion.span>
              </div>
              <div
                className="mt-2 h-2 rounded-full bg-muted overflow-hidden"
                role="progressbar"
                aria-label="Purse spent"
                aria-valuenow={myTeam.spent}
                aria-valuemin={0}
                aria-valuemax={rule.purse}
              >
                <div
                  className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ transform: `scaleX(${Math.min(1, rule.purse > 0 ? myTeam.spent / rule.purse : 0)})` }}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-xs text-muted-foreground tnum">
                <span>spent {myTeam.spent >= 100 ? `${(myTeam.spent / 100).toFixed(1)} Cr` : `${myTeam.spent} L`}</span>
                <span>
                  squad {myTeam.squad.length}/{rule.maxSquad} ({rule.maxSquad - myTeam.squad.length} slots) · OS {myTeam.overseasCount}/{rule.maxOverseas}
                </span>
              </div>
              {(myTeam.retentionSpent ?? 0) > 0 && (
                <div className="mt-1 flex justify-between text-[0.6875rem] text-muted-foreground/80 tnum">
                  <span>retentions: {myTeam.retentionSpent} L</span>
                  <span>auction: {myTeam.auctionSpent ?? 0} L</span>
                </div>
              )}
              {myTeam.squad.length > 0 && (
                <div className="mt-1.5 flex gap-2 border-t border-border/40 pt-1.5 text-[0.6875rem] text-muted-foreground">
                  <span>Bat: {myTeam.roleCounts?.BATTER ?? 0}</span>
                  <span>Bowl: {myTeam.roleCounts?.BOWLER ?? 0}</span>
                  <span>AR: {myTeam.roleCounts?.ALL_ROUNDER ?? 0}</span>
                  <span>WK: {myTeam.roleCounts?.WICKETKEEPER ?? 0}</span>
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-border/70">
            <div className="flex items-center justify-between px-4 pt-3 pb-1.5">
              <p className="eyebrow text-muted-foreground">Squad ({myTeam.squad.length})</p>
              <span className="text-[0.6875rem] text-muted-foreground">
                {rule.maxSquad - myTeam.squad.length > 0 ? `${rule.maxSquad - myTeam.squad.length} available` : 'Full'}
              </span>
            </div>
            <div className="max-h-64 overflow-y-auto scroll-thin px-2 pb-2">
              {myTeam.squad.length === 0 ? (
                <p className="px-2 py-4 text-sm text-muted-foreground">No players yet — the gavel awaits.</p>
              ) : (
                <ul>
                  <AnimatePresence initial={false}>
                    {[...myTeam.squad]
                      .sort((a, b) => b.price - a.price)
                      .map((entry) => {
                        const player = playerById.get(entry.playerId)
                        const isRet = entry.acquisitionType === 'RETAINED'
                        return (
                          <motion.li
                            key={entry.id}
                            initial={reduceMotion ? false : { opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-muted/50 transition-colors"
                          >
                            <PlayerAvatar name={entry.playerName || player?.name || 'Player'} role={entry.role || player?.role || 'BATTER'} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5 truncate">
                                <span className="text-sm font-medium truncate">{entry.playerName || player?.name}</span>
                                {isRet ? (
                                  <span className="text-[0.625rem] bg-amber-500/15 text-amber-400 font-bold px-1 rounded uppercase tracking-wider shrink-0">
                                    RET
                                  </span>
                                ) : (
                                  <span className="text-[0.625rem] bg-primary/15 text-primary font-bold px-1 rounded uppercase tracking-wider shrink-0">
                                    BUY
                                  </span>
                                )}
                              </span>
                              <span className="flex items-center gap-1.5">
                                <RoleBadge role={entry.role || player?.role || 'BATTER'} />
                                {(entry.isOverseas ?? player?.isOverseas) && (
                                  <span className="text-[0.625rem] text-muted-foreground uppercase font-condensed tracking-wider">OS</span>
                                )}
                              </span>
                            </span>
                            <PriceTag lakh={entry.price} size="sm" compact className="shrink-0" />
                          </motion.li>
                        )
                      })}
                  </AnimatePresence>
                </ul>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section aria-label="Spectator" className="rounded-2xl border bg-card p-4">
          <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Eye className="size-4" /> {me ? 'Spectator seat — enjoy the show' : 'You are watching this room'}
          </p>
        </section>
      )}

      {/* ── rival teams (expandable to inspect every squad live) ────── */}
      <section aria-label="Other teams" className="rounded-2xl border bg-card p-2">
        <div className="flex items-center justify-between px-2.5 pt-1.5 pb-2">
          <p className="eyebrow text-muted-foreground">The table</p>
          {anyRivalHasPlayers && (
            <button
              type="button"
              onClick={toggleAllOthers}
              className="font-condensed text-[0.6875rem] uppercase tracking-wider text-muted-foreground hover:text-primary transition-colors"
            >
              {allOthersExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          )}
        </div>
        <ul className="space-y-1">
          {others.map((t) => {
            const f = franchiseById.get(t.franchiseId)
            if (!f) return null
            const owner = participants.find((p) => p.franchiseId === t.franchiseId)
            const isHighBidder = runtime?.currentBid?.franchiseId === t.franchiseId
            const isExpanded = expandedIds.has(t.franchiseId)
            return (
              <li
                key={t.franchiseId}
                className={cn(
                  'rounded-lg border border-transparent transition-colors',
                  isHighBidder && 'bg-primary/10 ring-1 ring-primary/30',
                  isExpanded && !isHighBidder && 'border-border/70 bg-muted/20'
                )}
              >
                <button
                  type="button"
                  onClick={() => toggleTeam(t.franchiseId)}
                  aria-expanded={isExpanded}
                  aria-label={`${f.name} squad details (${t.squad.length} of ${rule.maxSquad} players)`}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <FranchiseCrest franchise={f} size="sm" dimmed={!t.canCompete} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="text-sm font-medium truncate">{f.name}</span>
                      {owner?.id === room.hostParticipantId && <Crown className="size-3 text-gold shrink-0" aria-label="Host" />}
                      {onlineFranchises.has(t.franchiseId) && (
                        <span
                          className="size-1.5 rounded-full bg-success shrink-0"
                          title="Owner connected"
                          aria-label={`${owner?.displayName ?? 'Owner'} is connected`}
                        />
                      )}
                    </span>
                    <span className="block text-xs text-muted-foreground truncate">
                      {owner ? owner.displayName : 'Unclaimed'}
                      {isHighBidder && <span className="text-primary font-medium"> · bidding</span>}
                    </span>
                  </span>
                  <span className="text-right shrink-0">
                    <PriceTag lakh={t.purseRemaining} size="sm" compact />
                    <span className="block text-[0.6875rem] text-muted-foreground tnum">
                      {t.squad.length}/{rule.maxSquad}
                      {!t.canCompete && ' · done'}
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      'size-4 shrink-0 text-muted-foreground transition-transform duration-200',
                      isExpanded && 'rotate-180 text-foreground'
                    )}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <RivalSquadPanel
                        squad={t.squad}
                        playerById={playerById}
                        overseasCount={t.overseasCount}
                        maxOverseas={rule.maxOverseas}
                        purseRemaining={t.purseRemaining}
                        spent={t.spent}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
})

const ROLE_DISPLAY_ORDER: PlayerRole[] = ['BATTER', 'WICKETKEEPER', 'ALL_ROUNDER', 'BOWLER']

function RivalSquadPanel({
  squad,
  playerById,
  overseasCount,
  maxOverseas,
  purseRemaining,
  spent,
}: {
  squad: SquadEntryDTO[]
  playerById: Map<string, PlayerDTO>
  overseasCount: number
  maxOverseas: number
  purseRemaining: number
  spent: number
}) {
  const grouped = useMemo(() => {
    const byRole = new Map<PlayerRole, SquadEntryDTO[]>()
    for (const r of ROLE_DISPLAY_ORDER) byRole.set(r, [])
    for (const entry of squad) {
      const p = playerById.get(entry.playerId)
      const r = entry.role || p?.role || 'BATTER'
      const list = byRole.get(r)
      if (list) list.push(entry)
      else byRole.set(r, [entry])
    }
    return ROLE_DISPLAY_ORDER.map((r) => ({
      role: r,
      items: (byRole.get(r) ?? []).sort((a, b) => b.price - a.price),
    })).filter((g) => g.items.length > 0)
  }, [squad, playerById])

  return (
    <div className="border-t border-border/60 px-3 pb-3 pt-2.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[0.6875rem] text-muted-foreground tnum">
        <span>
          OS: <strong className="text-foreground">{overseasCount}</strong>/{maxOverseas}
        </span>
        <span>
          Purse: <strong className="text-primary">{formatPriceCompact(purseRemaining)}</strong>
        </span>
        <span>
          Spent: <strong className="text-gold">{formatPriceCompact(spent)}</strong>
        </span>
      </div>

      {squad.length === 0 ? (
        <p className="rounded-md border border-dashed border-border/70 bg-muted/20 px-2.5 py-2.5 text-center text-xs text-muted-foreground">
          No players signed yet.
        </p>
      ) : (
        <div className="max-h-56 overflow-y-auto scroll-thin space-y-2.5 pr-0.5">
          {grouped.map(({ role, items }) => (
            <div key={role} className="space-y-1">
              <p className="font-condensed text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-primary/90">
                {roleLabel(role)} ({items.length})
              </p>
              <ul className="space-y-1">
                {items.map((entry) => {
                  const player = playerById.get(entry.playerId)
                  const name = entry.playerName || player?.name || 'Player'
                  const isRet = entry.acquisitionType === 'RETAINED'
                  const isOS = entry.isOverseas ?? player?.isOverseas
                  return (
                    <li
                      key={entry.id}
                      className="flex items-center gap-2 rounded-md bg-background/50 px-2 py-1 text-xs"
                    >
                      <PlayerAvatar name={name} role={entry.role || player?.role || 'BATTER'} size="sm" />
                      <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
                      {isOS && (
                        <span className="text-[0.625rem] text-muted-foreground uppercase font-condensed tracking-wider shrink-0">
                          OS
                        </span>
                      )}
                      {isRet ? (
                        <span className="text-[0.5625rem] bg-amber-500/15 text-amber-400 font-bold px-1 rounded uppercase tracking-wider shrink-0">
                          RET
                        </span>
                      ) : (
                        <span className="text-[0.5625rem] bg-primary/15 text-primary font-bold px-1 rounded uppercase tracking-wider shrink-0">
                          BUY
                        </span>
                      )}
                      <PriceTag lakh={entry.price} size="sm" compact className="shrink-0" />
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export type { FranchiseDTO, ParticipantDTO }
