import { Info, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { PlayerRole, RoomStatus } from '@shared/types'
import { roleShortLabel } from '@shared/rules'

/** Broadcast-style section heading: eyebrow + display title + description. */
export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  className,
}: {
  eyebrow: string
  title: string
  description?: string
  align?: 'left' | 'center'
  className?: string
}) {
  return (
    <div className={cn('space-y-3', align === 'center' && 'text-center mx-auto max-w-2xl', className)}>
      <p className="eyebrow text-primary">{eyebrow}</p>
      <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">{title}</h2>
      {description && <p className="text-muted-foreground text-balance">{description}</p>}
    </div>
  )
}

const STATUS_STYLES: Record<RoomStatus, { label: string; dot: string; text: string }> = {
  LOBBY: { label: 'Lobby', dot: 'bg-muted-foreground', text: 'text-muted-foreground' },
  LIVE: { label: 'Live', dot: 'bg-primary countdown-pulse', text: 'text-primary' },
  PAUSED: { label: 'Paused', dot: 'bg-gold', text: 'text-gold' },
  COMPLETED: { label: 'Completed', dot: 'bg-success', text: 'text-success' },
  CLOSED: { label: 'Closed', dot: 'bg-muted-foreground', text: 'text-muted-foreground' },
}

export function StatusPill({ status, className }: { status: RoomStatus; className?: string }) {
  const s = STATUS_STYLES[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium',
        s.text,
        className
      )}
    >
      <span className={cn('size-1.5 rounded-full', s.dot)} aria-hidden="true" />
      {s.label}
    </span>
  )
}

import { ROLE_BADGE } from '@/components/player-avatar'

export function RoleBadge({ role, className }: { role: PlayerRole; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-1.5 py-0.5 text-[0.6875rem] font-semibold font-condensed uppercase tracking-wider',
        ROLE_BADGE[role],
        className
      )}
    >
      {roleShortLabel(role)}
    </span>
  )
}

export function SampleDataNote({ className }: { className?: string }) {
  return (
    <p
      className={cn(
        'inline-flex items-start gap-1.5 text-xs text-muted-foreground bg-muted/60 border border-border rounded-lg px-3 py-2',
        className
      )}
    >
      <Info className="size-3.5 mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        The player catalog is original <strong>illustrative sample data</strong> created for Dugout Arena.
        It is not affiliated with any real league, board or franchise.
      </span>
    </p>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center gap-3 py-12 px-6', className)}>
      <span className="inline-flex items-center justify-center size-12 rounded-full bg-muted text-muted-foreground">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <div className="space-y-1">
        <p className="font-display font-semibold text-lg">{title}</p>
        {description && <p className="text-sm text-muted-foreground max-w-sm">{description}</p>}
      </div>
      {action}
    </div>
  )
}
