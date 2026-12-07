import { cn } from '@/lib/utils'

/**
 * Dugout Arena brand identity — an original wordmark + paddle/ball monogram.
 * The paddle carries cricket-ball seam stitching: auction meets cricket.
 */

export function LogoMark({ className, size = 36 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <circle cx="20" cy="20" r="20" fill="currentColor" />
      <g transform="rotate(45 20 20)">
        {/* paddle face */}
        <rect x="12.5" y="5.5" width="15" height="17.5" rx="5" fill="var(--logo-face, #10150E)" />
        {/* handle */}
        <rect x="17.2" y="22" width="5.6" height="12" rx="2.8" fill="var(--logo-face, #10150E)" />
        {/* cricket-ball seam stitching */}
        <path
          d="M15.2 9.5c3.1 2.9 3.1 6.2 0 9.1"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M20.4 9.5c3.1 2.9 3.1 6.2 0 9.1"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('font-display font-bold tracking-tight select-none', className)}>
      <span className="text-foreground">Dugout </span>
      <span className="text-primary">Arena</span>
    </span>
  )
}

export function BrandLockup({
  className,
  markClassName,
  textClassName,
  compact = false,
}: {
  className?: string
  markClassName?: string
  textClassName?: string
  compact?: boolean
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className={cn('text-primary', markClassName)} size={compact ? 26 : 32} />
      <span className="flex flex-col leading-none">
        <Wordmark className={cn(compact ? 'text-lg' : 'text-xl', textClassName)} />
        {!compact && (
          <span className="eyebrow text-[0.5625rem] text-muted-foreground mt-1 hidden sm:block">
            Cricket Auction Arena
          </span>
        )}
      </span>
    </span>
  )
}
