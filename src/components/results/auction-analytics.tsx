import type { AuctionSummaryAnalyticsDTO, PlayerRole } from '@shared/types'
import { PriceTag } from '@/components/price'
import { roleLabel } from '@shared/rules'
import { Users, Gavel, Globe, IndianRupee, Layers, Sparkles } from 'lucide-react'

export function AuctionAnalyticsView({ analytics }: { analytics: AuctionSummaryAnalyticsDTO }) {
  const roles: PlayerRole[] = ['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKETKEEPER']

  return (
    <div className="space-y-6">
      {/* ── Metric cards grid ────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-condensed uppercase tracking-wider text-muted-foreground">
            <Users className="size-3.5 text-primary" /> Franchises
          </div>
          <p className="mt-2 font-display text-2xl font-bold tnum sm:text-3xl">
            {analytics.totalFranchises}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {analytics.totalPoolPlayers} total players
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-condensed uppercase tracking-wider text-muted-foreground">
            <Gavel className="size-3.5 text-gold" /> Total Sold
          </div>
          <p className="mt-2 font-display text-2xl font-bold tnum sm:text-3xl text-gold">
            {analytics.totalSold}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {analytics.totalUnsold} unsold · {analytics.totalRetained} retained
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-condensed uppercase tracking-wider text-muted-foreground">
            <IndianRupee className="size-3.5 text-primary" /> Auction Spend
          </div>
          <div className="mt-2">
            <PriceTag lakh={analytics.totalAuctionExpenditure} size="md" className="font-bold" />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Avg: {analytics.averageWinningBid > 0 ? `₹${analytics.averageWinningBid} L` : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-condensed uppercase tracking-wider text-muted-foreground">
            <Globe className="size-3.5 text-primary" /> Overseas Sold
          </div>
          <p className="mt-2 font-display text-2xl font-bold tnum sm:text-3xl">
            {analytics.overseasSold}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {analytics.indianSold} Indian players sold
          </p>
        </div>
      </div>

      {/* ── High & Low extremes ──────────────────────────────────────── */}
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        {analytics.highestWinningBid && (
          <div className="flex items-center justify-between rounded-xl border border-gold/30 bg-gold/5 p-4">
            <div>
              <p className="font-condensed text-xs uppercase tracking-wider text-gold font-semibold">
                Highest Auction Sale
              </p>
              <p className="font-display text-base font-bold truncate">
                {analytics.highestWinningBid.playerName}
              </p>
              <p className="text-xs text-muted-foreground">
                {roleLabel(analytics.highestWinningBid.role)} · {analytics.highestWinningBid.franchiseName}
              </p>
            </div>
            <PriceTag lakh={analytics.highestWinningBid.price} size="lg" className="text-gold font-bold" />
          </div>
        )}

        {analytics.lowestWinningBid && (
          <div className="flex items-center justify-between rounded-xl border border-border bg-card p-4">
            <div>
              <p className="font-condensed text-xs uppercase tracking-wider text-muted-foreground font-semibold">
                Lowest Auction Sale
              </p>
              <p className="font-display text-base font-bold truncate">
                {analytics.lowestWinningBid.playerName}
              </p>
              <p className="text-xs text-muted-foreground">
                {roleLabel(analytics.lowestWinningBid.role)} · {analytics.lowestWinningBid.franchiseName}
              </p>
            </div>
            <PriceTag lakh={analytics.lowestWinningBid.price} size="md" className="font-semibold" />
          </div>
        )}
      </div>

      {/* ── Role-wise sales breakdown ─────────────────────────────────── */}
      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h4 className="font-display text-sm font-semibold mb-3">Role-wise Auction Breakdown</h4>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {roles.map((r) => {
            const data = analytics.roleSales[r] ?? { count: 0, spend: 0 }
            return (
              <div key={r} className="rounded-lg border border-border/70 bg-muted/20 p-3">
                <span className="font-condensed text-xs uppercase font-medium text-muted-foreground">
                  {roleLabel(r)}s
                </span>
                <p className="mt-1 font-display text-xl font-bold tnum">{data.count} sold</p>
                <div className="mt-1">
                  <PriceTag lakh={data.spend} size="sm" className="text-muted-foreground" />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Player set-wise sales breakdown ──────────────────────────── */}
      {analytics.setSales && analytics.setSales.filter((s) => s.soldCount > 0).length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <h4 className="font-display text-sm font-semibold mb-3">Player Set Progression Sales</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-muted-foreground uppercase font-condensed">
                <tr>
                  <th scope="col" className="py-2 pr-3">Set</th>
                  <th scope="col" className="py-2 px-3 text-center">Order</th>
                  <th scope="col" className="py-2 px-3 text-center">Players Sold</th>
                  <th scope="col" className="py-2 pl-3 text-right">Set Expenditure</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {analytics.setSales
                  .filter((s) => s.soldCount > 0)
                  .map((s) => (
                    <tr key={s.setId}>
                      <td className="py-2.5 pr-3 font-medium">{s.setName}</td>
                      <td className="py-2.5 px-3 text-center text-muted-foreground tnum">{s.order}</td>
                      <td className="py-2.5 px-3 text-center font-semibold tnum">{s.soldCount}</td>
                      <td className="py-2.5 pl-3 text-right">
                        <PriceTag lakh={s.totalSpend} size="sm" />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
