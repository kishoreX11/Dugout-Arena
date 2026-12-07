'use client'

import { useState } from 'react'
import type { FranchiseStandingDTO, PlayerRole } from '@shared/types'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PriceTag } from '@/components/price'
import { RoleBadge } from '@/components/ui-bits'
import { Check, AlertCircle, ArrowUpDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export function StandingsTable({ standings }: { standings: FranchiseStandingDTO[] }) {
  const [sortKey, setSortKey] = useState<'spent' | 'remaining' | 'squad' | 'overseas'>('spent')
  const [sortAsc, setSortAsc] = useState(false)

  const sorted = [...standings].sort((a, b) => {
    let diff = 0
    if (sortKey === 'spent') diff = b.totalSpent - a.totalSpent
    else if (sortKey === 'remaining') diff = b.remainingPurse - a.remainingPurse
    else if (sortKey === 'squad') diff = b.squadSize - a.squadSize
    else if (sortKey === 'overseas') diff = b.overseasCount - a.overseasCount
    return sortAsc ? -diff : diff
  })

  function toggleSort(key: typeof sortKey) {
    if (sortKey === key) {
      setSortAsc(!sortAsc)
    } else {
      setSortKey(key)
      setSortAsc(false)
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/40 font-condensed text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th scope="col" className="py-3.5 pl-4 pr-3 sm:pl-6">Franchise</th>
              <th
                scope="col"
                className="cursor-pointer py-3.5 px-3 hover:text-foreground"
                onClick={() => toggleSort('squad')}
              >
                <span className="inline-flex items-center gap-1">
                  Squad <ArrowUpDown className="size-3" />
                </span>
              </th>
              <th scope="col" className="py-3.5 px-3">Ret / Buy</th>
              <th
                scope="col"
                className="cursor-pointer py-3.5 px-3 hover:text-foreground"
                onClick={() => toggleSort('spent')}
              >
                <span className="inline-flex items-center gap-1">
                  Total Spent <ArrowUpDown className="size-3" />
                </span>
              </th>
              <th
                scope="col"
                className="cursor-pointer py-3.5 px-3 hover:text-foreground"
                onClick={() => toggleSort('remaining')}
              >
                <span className="inline-flex items-center gap-1">
                  Purse Left <ArrowUpDown className="size-3" />
                </span>
              </th>
              <th
                scope="col"
                className="cursor-pointer py-3.5 px-3 hover:text-foreground"
                onClick={() => toggleSort('overseas')}
              >
                <span className="inline-flex items-center gap-1">
                  OS / Ind <ArrowUpDown className="size-3" />
                </span>
              </th>
              <th scope="col" className="py-3.5 px-3">Role Distribution</th>
              <th scope="col" className="py-3.5 px-3 pr-4 sm:pr-6">Rules Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {sorted.map((item) => {
              const allRulesMet =
                item.minSquadSatisfied && item.maxSquadRespected && item.overseasLimitRespected

              return (
                <tr key={item.franchise.id} className="transition-colors hover:bg-muted/30">
                  <td className="py-3.5 pl-4 pr-3 sm:pl-6">
                    <div className="flex items-center gap-3">
                      <FranchiseCrest franchise={item.franchise} size="sm" />
                      <div className="min-w-0">
                        <span className="block font-medium truncate">{item.franchise.name}</span>
                        <span className="text-xs text-muted-foreground">{item.franchise.city}</span>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 tnum font-semibold">
                    {item.squadSize}
                    <span className="text-xs text-muted-foreground font-normal">
                      /{item.maxSquadAllowed}
                    </span>
                  </td>
                  <td className="py-3.5 px-3 text-xs tnum">
                    <span className="text-amber-500 font-medium">{item.retainedCount} ret</span>
                    <span className="mx-1 text-muted-foreground">·</span>
                    <span className="text-primary font-medium">{item.auctionCount} buy</span>
                  </td>
                  <td className="py-3.5 px-3">
                    <PriceTag lakh={item.totalSpent} size="sm" />
                    {(item.retentionSpent > 0 || item.auctionSpent > 0) && (
                      <span className="block text-[0.6875rem] text-muted-foreground tnum">
                        {item.retentionSpent > 0 ? `₹${item.retentionSpent}L ret` : ''}
                        {item.retentionSpent > 0 && item.auctionSpent > 0 ? ' + ' : ''}
                        {item.auctionSpent > 0 ? `₹${item.auctionSpent}L auc` : ''}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-3">
                    <PriceTag lakh={item.remainingPurse} size="sm" className="text-success font-semibold" />
                  </td>
                  <td className="py-3.5 px-3 text-xs tnum">
                    <span className="font-semibold text-foreground">{item.overseasCount}</span>
                    <span className="text-muted-foreground">/{item.maxOverseasAllowed} OS</span>
                    <span className="mx-1 text-muted-foreground">·</span>
                    <span>{item.indianCount} Ind</span>
                  </td>
                  <td className="py-3.5 px-3">
                    <div className="flex gap-1.5 text-[0.6875rem] text-muted-foreground tnum">
                      <span title="Batters">B: {item.roleCounts?.BATTER ?? 0}</span>
                      <span>·</span>
                      <span title="Bowlers">Bowl: {item.roleCounts?.BOWLER ?? 0}</span>
                      <span>·</span>
                      <span title="All-rounders">AR: {item.roleCounts?.ALL_ROUNDER ?? 0}</span>
                      <span>·</span>
                      <span title="Wicketkeepers">WK: {item.roleCounts?.WICKETKEEPER ?? 0}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-3 pr-4 sm:pr-6 text-xs">
                    {allRulesMet ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-500 text-[0.6875rem]">
                        <Check className="size-3" /> Valid squad
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 font-medium text-destructive text-[0.6875rem]">
                        <AlertCircle className="size-3" />
                        {!item.minSquadSatisfied
                          ? `Short of min (${item.minSquadRequired})`
                          : !item.maxSquadRespected
                            ? 'Over max capacity'
                            : 'Overseas cap exceeded'}
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="border-t border-border/60 bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
        Comparison table displays factual auction expenditures, squad sizes and rule compliance. No official champion is assigned.
      </div>
    </div>
  )
}
