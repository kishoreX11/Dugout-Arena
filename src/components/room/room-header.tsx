'use client'

import { memo, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  Flag,
  Loader2,
  LogOut,
  MoreHorizontal,
  Pause,
  Play,
  SkipForward,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import type { RoomSnapshotDTO } from '@shared/types'
import { StatusPill } from '@/components/ui-bits'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { FranchiseCrest } from '@/components/franchise-crest'
import { usePrefs } from '@/lib/prefs'
import type { ConnectionQuality } from './use-room-socket'

export const RoomHeader = memo(function RoomHeader({
  snapshot,
  connection,
  isHost,
  onClose,
  onKick,
  onLeave,
  onReport,
  onPause,
  onResume,
  onSkipLot,
}: {
  snapshot: RoomSnapshotDTO
  connection: ConnectionQuality
  isHost: boolean
  onClose: (reason?: string) => void
  onKick: (participantId: string) => void
  onLeave: () => void
  onReport: () => void
  onPause: () => void
  onResume: () => void
  onSkipLot: () => void
}) {
  const router = useRouter()
  const [copied, setCopied] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const { soundEffects, setSoundEffects } = usePrefs()
  const { room, participants, lots, runtime, myParticipantId } = snapshot

  function toggleSound() {
    const next = !soundEffects
    setSoundEffects(next)
    if (next) {
      // this click is the user gesture that unlocks the AudioContext
      void import('@/lib/sounds').then((m) => m.sounds.myTurn())
      toast.success('Table sounds on — ticks, gavels and hammer falls')
    } else {
      toast('Table sounds muted')
    }
  }

  const hammered = lots.length
  // Frozen pool = the true denominator (never grows; lots never return to the pool).
  const poolTotal = snapshot.poolPlayers.length
  const live = room.status === 'LIVE' || room.status === 'PAUSED'

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(room.code)
      setCopied(true)
      toast.success(`Room code ${room.code} copied`)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      toast.error('Could not copy — the code is ' + room.code)
    }
  }

  return (
    <header className="sticky top-0 z-30 w-full border-b border-border/70 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-3 sm:px-5">
        <Button variant="ghost" size="icon" aria-label="Back to play hub" onClick={() => router.push('/play')}>
          <ArrowLeft className="size-4.5" />
        </Button>

        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="font-display font-semibold truncate text-base sm:text-lg leading-none">{room.name}</h1>
          <button
            onClick={copyCode}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 font-display font-semibold tracking-[0.2em] text-sm tnum hover:border-primary/50 transition-colors"
            aria-label={`Copy room code ${room.code}`}
            title="Copy room code"
          >
            {room.code}
            {copied ? <Check className="size-3 text-success" /> : <Copy className="size-3 text-muted-foreground" />}
          </button>
          <span className="sm:hidden font-display font-semibold tracking-[0.18em] text-sm tnum text-muted-foreground">{room.code}</span>
        </div>

        <StatusPill status={room.status} className="hidden xs:inline-flex" />

        <PresenceChip snapshot={snapshot} />
        <AtTheTableChip snapshot={snapshot} />

        {live && poolTotal > 0 && (
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-muted-foreground tnum">
            <span className="eyebrow">Lot</span>
            <span className="font-semibold text-foreground">{hammered + 1}/{poolTotal}</span>
          </span>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
            aria-label={connection === 'connected' ? 'Connected' : 'Reconnecting'}
          >
            <span
              className={cn(
                'size-2 rounded-full',
                connection === 'connected' ? 'bg-success' : connection === 'reconnecting' ? 'bg-gold countdown-pulse' : 'bg-muted-foreground'
              )}
            />
            <span className="hidden sm:inline">{connection === 'connected' ? 'Live' : connection === 'reconnecting' ? 'Reconnecting…' : 'Connecting…'}</span>
          </span>

          <Button
            variant="ghost"
            size="icon"
            aria-label={soundEffects ? 'Mute table sounds' : 'Unmute table sounds'}
            aria-pressed={soundEffects}
            onClick={toggleSound}
            className={cn('hidden sm:inline-flex', soundEffects && 'text-primary hover:text-primary')}
          >
            {soundEffects ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </Button>

          <Button variant="ghost" size="icon" aria-label="Report this room" onClick={onReport} className="hidden sm:inline-flex">
            <Flag className="size-4" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Room menu">
                <MoreHorizontal className="size-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="eyebrow text-muted-foreground">{room.format === 'MEGA' ? 'Mega' : 'Mini'} auction · {room.isPublic ? 'Public' : 'Private'}</DropdownMenuLabel>
              <DropdownMenuItem onClick={copyCode}>
                <Copy className="size-4" /> Copy room code
              </DropdownMenuItem>
              <DropdownMenuItem onClick={toggleSound}>
                {soundEffects ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                {soundEffects ? 'Mute table sounds' : 'Unmute table sounds'}
              </DropdownMenuItem>
              {isHost && live && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="eyebrow text-muted-foreground">Host controls</DropdownMenuLabel>
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setConfirmClose(true)}>
                    <X className="size-4" /> Close room for everyone
                  </DropdownMenuItem>
                </>
              )}
              {!isHost && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setConfirmLeave(true)}>
                    <LogOut className="size-4" /> Leave room
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* host quick controls for live auction */}
      {isHost && live && (
        <HostQuickBar snapshot={snapshot} onKick={onKick} onPause={onPause} onResume={onResume} onSkipLot={onSkipLot} />
      )}

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close this auction room?</AlertDialogTitle>
            <AlertDialogDescription>
              The room closes for all participants. Squads and results so far stay saved and viewable in results.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it running</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                setConfirmClose(false)
                onClose('Closed by host')
              }}
            >
              Close room
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave this room?</AlertDialogTitle>
            <AlertDialogDescription>
              {room.status === 'LOBBY'
                ? 'Your franchise will be released back to the pool. You can rejoin with the room code.'
                : 'Your team and squad stay safe — rejoin with the same room code to jump back in.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setConfirmLeave(false); onLeave() }}>Leave</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  )
})

/** Slim second row of host controls while the auction is live. */
function HostQuickBar({
  snapshot,
  onKick,
  onPause,
  onResume,
  onSkipLot,
}: {
  snapshot: RoomSnapshotDTO
  onKick: (participantId: string) => void
  onPause: () => void
  onResume: () => void
  onSkipLot: () => void
}) {
  const { participants, runtime, myParticipantId, room } = snapshot
  const paused = room.status === 'PAUSED'
  const canSkip = runtime?.phase === 'BIDDING'
  const [kickTarget, setKickTarget] = useState<string | null>(null)
  const target = participants.find((p) => p.id === kickTarget)

  return (
    <div className="border-t border-border/60 bg-card/60">
      <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-3 sm:px-5 h-10 overflow-x-auto scroll-thin">
        <span className="eyebrow text-muted-foreground shrink-0">Host</span>
        <Button variant="outline" size="sm" className="h-7 text-xs shrink-0" onClick={paused ? onResume : onPause}>
          {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
          {paused ? 'Resume' : 'Pause'}
        </Button>
        {canSkip && (
          <Button variant="outline" size="sm" className="h-7 text-xs shrink-0" onClick={onSkipLot}>
            <SkipForward className="size-3.5" /> Skip lot
          </Button>
        )}
        <span className="h-4 w-px bg-border shrink-0" aria-hidden="true" />
        {participants
          .filter((p) => p.id !== myParticipantId)
          .slice(0, 8)
          .map((p) => (
            <button
              key={p.id}
              onClick={() => setKickTarget(p.id)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground hover:border-destructive/60 hover:text-foreground transition-colors"
              title={`Remove ${p.displayName} from the room`}
            >
              {p.displayName}
              <X className="size-3" />
            </button>
          ))}
      </div>

      <AlertDialog open={!!kickTarget} onOpenChange={(v) => !v && setKickTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {target?.displayName}?</AlertDialogTitle>
            <AlertDialogDescription>
              They will be removed from the room immediately.
              {room.status === 'LOBBY' ? ' Their franchise goes back into the pool.' : ' Their team stays in the auction but without a driver.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                if (kickTarget) onKick(kickTarget)
                setKickTarget(null)
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/**
 * Live spectator presence — how many joined spectators are connected to this
 * room right now (engine runtime state, not the static DB spectator count).
 * Two tabs of the same person count once. Shown only when someone is watching.
 */
function PresenceChip({ snapshot }: { snapshot: RoomSnapshotDTO }) {
  const watching = snapshot.presence?.watching ?? []
  const n = watching.length
  if (n === 0) return null
  const { myParticipantId } = snapshot

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${n === 1 ? 'One spectator is' : `${n} spectators are`} watching now — open the list`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 text-xs font-medium tnum text-foreground hover:border-primary/50 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Eye className="size-3.5" aria-hidden="true" />
          {n}
          <span className="hidden sm:inline">watching</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0">
        <div className="flex items-baseline justify-between border-b border-border/70 px-4 py-3">
          <p className="font-display font-semibold">Watching now</p>
          <span className="text-xs text-muted-foreground tnum">{n === 1 ? '1 spectator' : `${n} spectators`}</span>
        </div>
        <ul className="max-h-64 overflow-y-auto scroll-thin px-2 py-2">
          {watching.map((w) => (
            <li
              key={w.id}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-muted/60"
            >
              <span className="size-1.5 rounded-full bg-success shrink-0" aria-hidden="true" />
              <span className="min-w-0 truncate">{w.name}</span>
              {w.id === myParticipantId && (
                <span className="ml-auto font-condensed uppercase tracking-wide text-[0.65rem] font-semibold text-primary">you</span>
              )}
            </li>
          ))}
        </ul>
        <p className="border-t border-border/70 px-4 py-2.5 text-xs text-muted-foreground">
          Spectators connected to this room right now.
        </p>
      </PopoverContent>
    </Popover>
  )
}

/**
 * "At the table" — connected hosts + players (live dots for franchises).
 * Replaces the old static active-participant count with real presence.
 */
function AtTheTableChip({ snapshot }: { snapshot: RoomSnapshotDTO }) {
  const { myParticipantId, franchises } = snapshot
  const franchiseById = useMemo(() => new Map(franchises.map((f) => [f.id, f])), [franchises])
  const online = snapshot.presence?.online ?? []
  const n = online.length
  if (n === 0) return null

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${n === 1 ? 'One player is' : `${n} players are`} at the table — open the list`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-card px-2.5 text-xs font-medium tnum text-foreground hover:border-primary/50 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Users className="size-3.5" aria-hidden="true" />
          {n}
          <span className="hidden sm:inline">at the table</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <div className="flex items-baseline justify-between border-b border-border/70 px-4 py-3">
          <p className="font-display font-semibold">At the table</p>
          <span className="text-xs text-muted-foreground tnum">{n === 1 ? '1 player' : `${n} players`}</span>
        </div>
        <ul className="max-h-64 overflow-y-auto scroll-thin px-2 py-2">
          {online.map((o) => {
            const f = o.franchiseId ? franchiseById.get(o.franchiseId) : null
            return (
              <li
                key={o.id}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-muted/60"
              >
                {f ? (
                  <FranchiseCrest franchise={f} size="sm" />
                ) : (
                  <span className="grid size-6 place-items-center rounded-full bg-muted text-[0.625rem] font-bold shrink-0" aria-hidden="true">
                    {o.name?.[0]?.toUpperCase() ?? '?'}
                  </span>
                )}
                <span className="min-w-0 truncate">{o.name}</span>
                {o.id === myParticipantId ? (
                  <span className="ml-auto font-condensed uppercase tracking-wide text-[0.65rem] font-semibold text-primary">you</span>
                ) : (
                  <span className="ml-auto inline-flex items-center gap-1 text-[0.65rem] text-muted-foreground">
                    <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
                    {o.franchiseId ? f?.shortName : o.role === 'HOST' ? 'host' : 'no team'}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
        <p className="border-t border-border/70 px-4 py-2.5 text-xs text-muted-foreground">
          Franchises with a green dot have their owner connected.
        </p>
      </PopoverContent>
    </Popover>
  )
}
