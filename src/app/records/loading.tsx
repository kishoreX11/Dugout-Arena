import { Skeleton } from '@/components/ui/skeleton'

export default function RecordsLoading() {
  return (
    <>
      <div className="h-16 border-b border-border/70 bg-background/85" aria-hidden="true" />
      <main id="main" className="flex-1" aria-busy="true" aria-label="Loading records">
        <div className="floodlight border-b border-border/70">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 space-y-4">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-10 w-72" />
            <Skeleton className="h-5 w-full max-w-xl" />
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </main>
    </>
  )
}
