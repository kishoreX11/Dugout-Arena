import { Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { PlayerRole } from '@shared/types'

/**
 * Initials-based avatar with a role-coloured ring. We deliberately use original
 * monogram avatars instead of player photographs.
 */

export const ROLE_RING: Record<PlayerRole, string> = {
  BATTER: 'bg-role-bat/15 text-role-bat ring-role-bat/50',
  BOWLER: 'bg-role-bowl/15 text-role-bowl ring-role-bowl/50',
  ALL_ROUNDER: 'bg-role-ar/15 text-role-ar ring-role-ar/50',
  WICKETKEEPER: 'bg-role-wk/15 text-role-wk ring-role-wk/50',
}

export const ROLE_BADGE: Record<PlayerRole, string> = {
  BATTER: 'bg-role-bat/20 text-role-bat',
  BOWLER: 'bg-role-bowl/20 text-role-bowl',
  ALL_ROUNDER: 'bg-role-ar/20 text-role-ar',
  WICKETKEEPER: 'bg-role-wk/20 text-role-wk',
}

const SIZES = {
  sm: 'size-8 text-[0.6875rem]',
  md: 'size-11 text-sm',
  lg: 'size-16 text-lg',
  xl: 'size-24 text-3xl',
} as const

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase()
}

export function PlayerAvatar({
  name,
  role,
  marquee = false,
  size = 'md',
  className,
}: {
  name: string
  role: PlayerRole
  marquee?: boolean
  size?: keyof typeof SIZES
  className?: string
}) {
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex items-center justify-center rounded-full ring-2 font-display font-semibold tracking-wide',
          SIZES[size],
          ROLE_RING[role]
        )}
      >
        {initialsFor(name)}
      </span>
      {marquee && (
        <span
          className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center rounded-full bg-gold text-gold-foreground size-4.5 ring-2 ring-background"
          title="Marquee player"
        >
          <Star className="size-3" strokeWidth={2.5} />
        </span>
      )}
    </span>
  )
}
