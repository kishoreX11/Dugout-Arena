'use client'

import { useMemo } from 'react'
import type { FranchiseDTO } from '@shared/types'
import type { ReplayParticipantDTO, ReplayScript } from '@/lib/replay'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PriceTag } from '@/components/price'

interface SquadRow {
  franchise: FranchiseDTO
  owner: string | null
  players: number
  spent: number
}

/**
 * "How it ended" context rail — the final tables as the replay's epilogue.
 * Per franchise: crest, name, owner, squad size and total spend, tallied from
 * the replay's own SOLD steps.
 */
export function ReplaySideRail({ script }: { script: ReplayScript }) {
  const { franchises, participants, steps } = script

  const squads = useMemo<SquadRow[]>(() => {
    const tally = new Map<string, { players: number; spent: number }>()
    for (const step of steps) {
      if (step.kind === 'LOT_SOLD' && step.franchiseId) {
        const entry = tally.get(step.franchiseId) ?? { players: 0, spent: 0 }
        entry.players += 1
        entry.spent += step.price
        tally.set(step.franchiseId, entry)
      }
    }
    return franchises
      .map((franchise) => {
        const entry = tally.get(franchise.id) ?? { players: 0, spent: 0 }
        const owner =
          participants.find((p: ReplayParticipantDTO) => p.franchiseId === franchise.id)?.displayName ?? null
        return { franchise, owner, ...entry }
      })
      .sort((a, b) => b.spent - a.spent || a.franchise.order - b.franchise.order)
  }, [franchises, participants, steps])

  const soldCount = squads.reduce((sum, s) => sum + s.players, 0)
  const totalSpend = squads.reduce((sum, s) => sum + s.spent, 0)

  return (
    <aside aria-label="How it ended" className="rounded-xl border bg-card p-4">
      <p className="eyebrow text-primary">How it ended</p>
      <h3 className="mt-1 font-display text-lg font-bold">The final tables</h3>

      {squads.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No franchises on the board.</p>
      ) : (
        <ul className="mt-4 max-h-[32rem] space-y-2 overflow-y-auto scroll-thin">
          {squads.map(({ franchise, owner, players, spent }) => (
            <li
              key={franchise.id}
              className="flex items-center gap-3 rounded-lg border bg-background/40 px-3 py-2.5"
            >
              <FranchiseCrest franchise={franchise} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium leading-tight">{franchise.name}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {owner ?? 'Unclaimed'} · {players} {players === 1 ? 'player' : 'players'}
                </p>
              </div>
              <PriceTag
                lakh={spent}
                size="sm"
                className={spent > 0 ? 'text-gold' : 'text-muted-foreground'}
              />
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 border-t border-border/70 pt-3 text-xs leading-relaxed text-muted-foreground">
        {soldCount} {soldCount === 1 ? 'player' : 'players'} sold for{' '}
        <PriceTag lakh={totalSpend} size="sm" className="text-foreground" /> in play money — tallied
        from the replay&rsquo;s hammer falls.
      </p>
    </aside>
  )
}
