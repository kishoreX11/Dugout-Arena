'use client'

import { memo } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Globe2, Star, Zap } from 'lucide-react'
import type { PlayerDTO, PlayerStatsDTO } from '@shared/types'
import { roleLabel } from '@shared/rules'
import { PlayerAvatar } from '@/components/player-avatar'
import { RoleBadge } from '@/components/ui-bits'
import { PriceTag } from '@/components/price'
import { cn } from '@/lib/utils'

/**
 * The player under the hammer — the visual centrepiece of the live room.
 */
export const Spotlight = memo(function Spotlight({
  player,
  activeSetName,
  activeSetOrder,
}: {
  player: PlayerDTO
  activeSetName?: string | null
  activeSetOrder?: number | null
}) {
  const reduceMotion = useReducedMotion()
  return (
    <motion.section
      key={player.id}
      aria-label={`Player spotlight: ${player.name}`}
      initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? undefined : { opacity: 0, y: -8, scale: 0.99 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl border bg-card overflow-hidden"
    >
      <div className="floodlight relative p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row gap-5">
          <div className="flex items-start gap-4 sm:flex-col sm:items-center sm:gap-3 mx-auto sm:mx-0">
            <PlayerAvatar name={player.name} role={player.role} marquee={player.isMarquee} size="xl" />
          </div>

          <div className="min-w-0 flex-1 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <AnimatePresence mode="wait" initial={false}>
                {activeSetName && (
                  <motion.span
                    key={`${activeSetOrder ?? ''}-${activeSetName}`}
                    initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={reduceMotion ? undefined : { opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="inline-flex items-center gap-1 rounded-md bg-primary/15 border border-primary/25 px-2 py-0.5 text-[0.6875rem] font-semibold text-primary font-condensed uppercase tracking-wider"
                  >
                    {activeSetOrder ? `Set ${activeSetOrder} · ` : ''}{activeSetName}
                  </motion.span>
                )}
              </AnimatePresence>
              <RoleBadge role={player.role} />
              {player.isMarquee && (
                <span className="inline-flex items-center gap-1 rounded-md bg-gold/20 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-gold font-condensed uppercase tracking-wider">
                  <Star className="size-3" /> Marquee
                </span>
              )}
              {player.isOverseas && (
                <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[0.6875rem] font-semibold text-muted-foreground font-condensed uppercase tracking-wider">
                  <Globe2 className="size-3" /> Overseas
                </span>
              )}
            </div>

            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
              {player.name}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {player.nationality} · {player.battingStyle}
              {player.bowlingStyle ? ` · ${player.bowlingStyle}` : ''}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-x-6 gap-y-2">
              <div>
                <p className="eyebrow text-muted-foreground">Base price</p>
                <PriceTag lakh={player.basePrice} size="xl" className="mt-1" />
              </div>
              <div>
                <p className="eyebrow text-muted-foreground">Rating</p>
                <p className="mt-1 inline-flex items-center gap-1.5 font-display font-semibold text-xl tnum">
                  <Zap className="size-4 text-gold" aria-hidden="true" />
                  {player.rating}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {player.stats && (
        <div className="border-t border-border/70 bg-muted/30 px-5 sm:px-6 py-3.5">
          <p className="eyebrow text-muted-foreground mb-2.5">Sample career numbers</p>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2.5">
            <Stat label="Matches" value={player.stats.matches} />
            {player.stats.runs !== undefined && <Stat label="Runs" value={player.stats.runs} />}
            {player.stats.strikeRate !== undefined && <Stat label="S/R" value={player.stats.strikeRate} />}
            {player.stats.battingAverage !== undefined && <Stat label="Avg" value={player.stats.battingAverage} />}
            {player.stats.wickets !== undefined && <Stat label="Wickets" value={player.stats.wickets} />}
            {player.stats.economy !== undefined && <Stat label="Econ" value={player.stats.economy} />}
            {player.stats.dismissals !== undefined && <Stat label="Dismissals" value={player.stats.dismissals} />}
          </dl>
        </div>
      )}
    </motion.section>
  )
})

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-display font-semibold tnum">{value}</dd>
    </div>
  )
}

/** Compact spotlight used on mobile while bidding. */
export function SpotlightMini({ player }: { player: PlayerDTO }) {
  return (
    <div className="flex items-center gap-3">
      <PlayerAvatar name={player.name} role={player.role} marquee={player.isMarquee} size="lg" />
      <div className="min-w-0">
        <p className="font-display font-semibold truncate leading-tight">{player.name}</p>
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <RoleBadge role={player.role} />
          <span className="tnum">base {player.basePrice >= 100 ? `${(player.basePrice / 100).toFixed(player.basePrice % 100 === 0 ? 0 : 1)} Cr` : `${player.basePrice} L`}</span>
        </p>
      </div>
    </div>
  )
}

export type { PlayerStatsDTO }
