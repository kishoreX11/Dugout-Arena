import { Skeleton } from '@/components/ui/skeleton'

export default function ReplayLoading() {
  return (
    <>
      <div className="h-16 border-b border-border/70 bg-background/85" aria-hidden="true" />
      <main id="main" className="flex-1" aria-busy="true" aria-label="Loading auction replay">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
          <div className="space-y-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-9 w-72 max-w-full" />
          </div>
          <Skeleton className="h-24 rounded-2xl" />
          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <Skeleton className="h-80 rounded-2xl" />
            <Skeleton className="h-80 rounded-2xl" />
          </div>
        </div>
      </main>
    </>
  )
}
