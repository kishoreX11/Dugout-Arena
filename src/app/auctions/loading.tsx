import { Skeleton } from '@/components/ui/skeleton'

export default function AuctionsLoading() {
  return (
    <>
      <div className="h-16 border-b border-border/70 bg-background/85" aria-hidden="true" />
      <main id="main" className="flex-1" aria-busy="true" aria-label="Loading public auctions">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-3">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-9 w-56" />
              <Skeleton className="h-4 w-96 max-w-full" />
            </div>
            <Skeleton className="h-9 w-32 rounded-md" />
          </div>
          <Skeleton className="h-11 w-full rounded-lg" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-52 rounded-xl" />
            ))}
          </div>
        </div>
      </main>
    </>
  )
}
