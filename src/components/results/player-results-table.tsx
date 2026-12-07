'use client'

import { useMemo, useState } from 'react'
import type { FranchiseDTO, PlayerAuctionOutcomeDTO, PlayerRole } from '@shared/types'
import { FranchiseCrest } from '@/components/franchise-crest'
import { PlayerAvatar } from '@/components/player-avatar'
import { RoleBadge } from '@/components/ui-bits'
import { PriceTag } from '@/components/price'
import { Search, Filter, ArrowUpDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export function PlayerResultsTable({
  outcomes,
  franchises,
}: {
  outcomes: PlayerAuctionOutcomeDTO[]
  franchises: FranchiseDTO[]
}) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SOLD' | 'UNSOLD' | 'RETAINED'>('ALL')
  const [roleFilter, setRoleFilter] = useState<string>('ALL')
  const [franchiseFilter, setFranchiseFilter] = useState<string>('ALL')
  const [natFilter, setNatFilter] = useState<'ALL' | 'IND' | 'OS'>('ALL')
  const [sortOrder, setSortOrder] = useState<'PRICE_DESC' | 'PRICE_ASC' | 'NAME_ASC'>('PRICE_DESC')

  const filtered = useMemo(() => {
    return outcomes
      .filter((p) => {
        // Search query
        if (query.trim() && !p.playerName.toLowerCase().includes(query.toLowerCase())) {
          return false
        }
        // Status filter
        if (statusFilter !== 'ALL' && p.status !== statusFilter) {
          return false
        }
        // Role filter
        if (roleFilter !== 'ALL' && p.role !== roleFilter) {
          return false
        }
        // Franchise filter
        if (franchiseFilter !== 'ALL' && p.franchise?.id !== franchiseFilter) {
          return false
        }
        // Nationality filter
        if (natFilter === 'OS' && !p.isOverseas) return false
        if (natFilter === 'IND' && p.isOverseas) return false

        return true
      })
      .sort((a, b) => {
        if (sortOrder === 'NAME_ASC') {
          return a.playerName.localeCompare(b.playerName)
        }
        const priceA = a.price ?? 0
        const priceB = b.price ?? 0
        if (sortOrder === 'PRICE_DESC') {
          return priceB - priceA || a.playerName.localeCompare(b.playerName)
        }
        return priceA - priceB || a.playerName.localeCompare(b.playerName)
      })
  }, [outcomes, query, statusFilter, roleFilter, franchiseFilter, natFilter, sortOrder])

  return (
    <div className="space-y-4">
      {/* ── Filters bar ─────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          {/* Search box */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by player name..."
              className="w-full rounded-lg border border-border bg-muted/40 py-2 pl-9 pr-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {/* Status filter pills */}
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'SOLD', 'RETAINED', 'UNSOLD'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  'rounded-lg px-2.5 py-1 text-xs font-semibold uppercase tracking-wider transition-colors',
                  statusFilter === st
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Secondary filters row */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/50 text-xs">
          {/* Role select */}
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="ALL">All Roles</option>
            <option value="BATTER">Batter</option>
            <option value="BOWLER">Bowler</option>
            <option value="ALL_ROUNDER">All-Rounder</option>
            <option value="WICKETKEEPER">Wicketkeeper</option>
          </select>

          {/* Franchise select */}
          <select
            value={franchiseFilter}
            onChange={(e) => setFranchiseFilter(e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="ALL">All Franchises</option>
            {franchises.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          {/* Nationality select */}
          <select
            value={natFilter}
            onChange={(e) => setNatFilter(e.target.value as any)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="ALL">All Nationalities</option>
            <option value="IND">Indian</option>
            <option value="OS">Overseas</option>
          </select>

          {/* Sort order select */}
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as any)}
            className="ml-auto rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="PRICE_DESC">Price: High to Low</option>
            <option value="PRICE_ASC">Price: Low to High</option>
            <option value="NAME_ASC">Player Name: A–Z</option>
          </select>

          <span className="text-muted-foreground tnum">
            {filtered.length} of {outcomes.length} players
          </span>
        </div>
      </div>

      {/* ── Results list ─────────────────────────────────────────────── */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No players match your active filters.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 font-condensed text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th scope="col" className="py-3 pl-4 pr-3 sm:pl-6">Player</th>
                  <th scope="col" className="py-3 px-3">Role</th>
                  <th scope="col" className="py-3 px-3">Status</th>
                  <th scope="col" className="py-3 px-3">Winning Franchise</th>
                  <th scope="col" className="py-3 px-3 pr-4 sm:pr-6 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filtered.map((p) => {
                  const isSold = p.status === 'SOLD'
                  const isRet = p.status === 'RETAINED'
                  const isUnsold = p.status === 'UNSOLD'

                  return (
                    <tr key={p.playerId} className="transition-colors hover:bg-muted/30">
                      <td className="py-3 pl-4 pr-3 sm:pl-6">
                        <div className="flex items-center gap-2.5">
                          <PlayerAvatar name={p.playerName} role={p.role} size="sm" />
                          <div className="min-w-0">
                            <span className="block font-medium truncate">{p.playerName}</span>
                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <span>{p.nationality}</span>
                              {p.isOverseas && (
                                <span className="font-condensed font-semibold text-[0.625rem] text-primary uppercase">
                                  OS
                                </span>
                              )}
                              <span>·</span>
                              <span>{p.isCapped ? 'Capped' : 'Uncapped'}</span>
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <RoleBadge role={p.role} />
                      </td>
                      <td className="py-3 px-3 text-xs">
                        {isSold && (
                          <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                            SOLD
                          </span>
                        )}
                        {isRet && (
                          <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-500">
                            RETAINED
                          </span>
                        )}
                        {isUnsold && (
                          <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 font-semibold text-muted-foreground">
                            UNSOLD
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {p.franchise ? (
                          <div className="flex items-center gap-2">
                            <FranchiseCrest franchise={p.franchise} size="sm" />
                            <span className="text-xs font-medium truncate">{p.franchise.name}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 pr-4 sm:pr-6 text-right">
                        {p.price != null ? (
                          <div>
                            <PriceTag lakh={p.price} size="sm" className="font-semibold" />
                            <span className="block text-[0.625rem] text-muted-foreground tnum">
                              Base: ₹{p.basePrice} L
                            </span>
                          </div>
                        ) : (
                          <div>
                            <span className="text-xs text-muted-foreground font-mono">Unsold</span>
                            <span className="block text-[0.625rem] text-muted-foreground tnum">
                              Base: ₹{p.basePrice} L
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
