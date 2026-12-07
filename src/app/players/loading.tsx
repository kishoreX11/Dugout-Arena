import { Skeleton } from '@/components/ui/skeleton'

export default function PlayersLoading() {
  return (
    <>
      <div className="h-16 border-b border-border/70 bg-background/85" aria-hidden="true" />
      <main id="main" className="flex-1" aria-busy="true" aria-label="Loading player pool">
        <div className="floodlight border-b border-border/70">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 space-y-4">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-11 w-64 sm:w-80" />
            <Skeleton className="h-5 w-full max-w-xl" />
            <div className="flex flex-wrap gap-3 pt-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-6 w-28 rounded-full" />
              ))}
            </div>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 space-y-6">
          <Skeleton className="h-28 w-full rounded-xl" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-52 rounded-xl" />
            ))}
          </div>
        </div>
      </main>
    </>
  )
}
