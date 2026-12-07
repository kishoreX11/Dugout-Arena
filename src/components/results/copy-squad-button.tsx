'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import type { PlayerRole } from '@shared/types'
import { formatPrice, roleShortLabel } from '@shared/rules'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface SquadLine {
  name: string
  role: PlayerRole
  price: number
  isOverseas: boolean
}

/**
 * Copies a shareable plain-text squad card (for pasting into group chats).
 * Server-rendered pages mount it per team card; the text is built from props
 * at click time so it always reflects the passed (already-DB-derived) rows.
 */
export function CopySquadButton({
  franchiseName,
  roomName,
  roomCode,
  purse,
  spent,
  squad,
  maxSquad,
  overseas,
  maxOverseas,
  className,
}: {
  franchiseName: string
  roomName: string
  roomCode: string
  purse: number
  spent: number
  squad: SquadLine[]
  maxSquad: number
  overseas: number
  maxOverseas: number
  className?: string
}) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    const lines = [
      `${franchiseName} — ${roomName} (Dugout Arena room ${roomCode})`,
      `Spent ${formatPrice(spent)} of ${formatPrice(purse)} · ${squad.length}/${maxSquad} squad · ${overseas}/${maxOverseas} overseas`,
    ]
    if (squad.length === 0) {
      lines.push('Went home empty-handed — not a single buy.')
    } else {
      squad.forEach((s, i) => {
        lines.push(
          `${i + 1}. ${s.name} (${roleShortLabel(s.role)}${s.isOverseas ? ' · overseas' : ''}) — ${formatPrice(s.price)}`
        )
      })
    }
    const text = lines.join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success(`${franchiseName} squad copied — paste it anywhere`)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Could not copy — select the squad list and copy manually')
    }
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => void copy()}
      aria-label={`Copy the ${franchiseName} squad as text`}
      title="Copy squad as text"
      className={cn(
        'size-8 shrink-0 text-muted-foreground hover:text-foreground',
        copied && 'text-success hover:text-success',
        className
      )}
    >
      {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
    </Button>
  )
}
