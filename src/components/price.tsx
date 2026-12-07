import { cn } from '@/lib/utils'
import { formatPrice, formatPriceCompact } from '@shared/rules'

/**
 * Money displays. All values are integers in lakh; formatting happens in one
 * place so every price on the platform reads consistently.
 */

export function PriceTag({
  lakh,
  compact = false,
  size = 'md',
  className,
  emphasize = false,
}: {
  lakh: number
  compact?: boolean
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'display'
  className?: string
  emphasize?: boolean
}) {
  const sizes = {
    sm: 'text-xs',
    md: 'text-sm',
    lg: 'text-base',
    xl: 'text-xl',
    display: 'text-3xl sm:text-4xl',
  } as const
  return (
    <span
      className={cn(
        'font-display font-semibold tnum',
        sizes[size],
        emphasize && 'text-primary',
        className
      )}
    >
      {compact ? formatPriceCompact(lakh) : formatPrice(lakh)}
    </span>
  )
}
