'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, DoorOpen, Loader2, Lock, SearchX, Trophy, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import type { Ack } from '@shared/types'
import { usePrefs } from '@/lib/prefs'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { EmptyState } from '@/components/ui-bits'
import { ReportDialog } from '@/components/flows/report-dialog'
import { useRoomSocket } from './use-room-socket'
import { useIsDesktop } from './live/countdown'
import { RoomHeader } from './room-header'
import { LobbyView } from './lobby-view'
import { Spotlight } from './live/spotlight'
import { BidStage } from './live/bid-stage'
import { BidLadder } from './live/bid-ladder'
import { Timeline } from './live/timeline'
import { TeamsRail } from './live/teams-rail'
import { ChatPanel } from './live/chat-panel'

export function RoomClient({ code }: { code: string }) {
  const router = useRouter()
  const { snapshot, connection, fatal, closedReason, serverOffset, actions } = useRoomSocket(code)
  const { soundEffects } = usePrefs()
  const isDesktop = useIsDesktop()
  const [reportOpen, setReportOpen] = useState(false)
  const [slowEnter, setSlowEnter] = useState(false)

  useEffect(() => {
    if (snapshot || fatal) return
    const t = setTimeout(() => setSlowEnter(true), 4500)
    return () => clearTimeout(t)
  }, [snapshot, fatal])

  const me = useMemo(
    () => snapshot?.participants.find((p) => p.id === snapshot.myParticipantId) ?? null,
    [snapshot]
  )
  const isHost = !!snapshot && me?.id === snapshot.room.hostParticipantId

  // rival bid tick sound
  const lastBidAmount = useRef<number | null>(null)
  useEffect(() => {
    const amount = snapshot?.runtime?.currentBid?.amount ?? null
    if (amount != null && lastBidAmount.current != null && amount !== lastBidAmount.current && soundEffects) {
      if (snapshot?.runtime?.currentBid?.participantId !== snapshot?.myParticipantId) {
        void import('@/lib/sounds').then((m) => m.sounds.bidTick())
      }
    }
    lastBidAmount.current = amount
  }, [snapshot?.runtime?.currentBid?.amount, snapshot?.runtime?.currentBid?.participantId, snapshot?.myParticipantId, soundEffects])

  // completed → offer results (auto-redirect)
  useEffect(() => {
    if (snapshot?.room.status !== 'COMPLETED') return
    const t = setTimeout(() => router.push(`/results/${code}`), 7000)
    return () => clearTimeout(t)
  }, [snapshot?.room.status, code, router])

  // ── action wrappers (toast feedback) ──────────────────────────────────────
  const wrap = useCallback(
    async (ack: Promise<Ack>, success?: string) => {
      const res = await ack
      if (res.ok) {
        if (success) toast.success(success)
      } else if (res.error) {
        toast.error(res.error.message)
      }
      return res
    },
    []
  )

  const handleSelectTeam = useCallback(
    async (franchiseId: string) => {
      const res = await actions.selectTeam(franchiseId)
      if (res.ok) {
        // success is visible in the lobby itself — no toast needed
      } else if (res.error) {
        toast.error(res.error.code === 'TEAM_TAKEN' ? 'Someone grabbed that franchise first — pick another' : res.error.message)
      }
    },
    [actions]
  )

  const handleJoinAs = useCallback(
    async (as: 'player' | 'spectator') => {
      await wrap(actions.joinAs(as), as === 'player' ? 'You joined the auction' : 'Watching as spectator')
    },
    [actions, wrap]
  )

  const handleStart = useCallback(async () => {
    const res = await actions.start()
    if (!res.ok && res.error) toast.error(res.error.message)
  }, [actions])

  const handleNominate = useCallback(
    async (playerId: string) => {
      const res = await actions.nominate(playerId)
      if (!res.ok && res.error) toast.error(res.error.message)
    },
    [actions]
  )

  const handleLeave = useCallback(async () => {
    const res = await actions.leaveRoom()
    if (res.ok || res.error?.code === 'NOT_HOST') {
      if (res.error?.code === 'NOT_HOST') toast.error('Hosts close the room instead of leaving it')
      else router.push('/play')
    }
  }, [actions, router])

  const handleClose = useCallback(
    async (reason?: string) => {
      await wrap(actions.closeRoom(reason), 'Room closed')
    },
    [actions, wrap]
  )

  // ═══ render gates ═════════════════════════════════════════════════════════
  if (fatal) {
    return (
      <main id="main" className="flex-1 grid place-items-center px-4">
        {fatal.code === 'NOT_FOUND' ? (
          <EmptyState
            icon={SearchX}
            title="No room with that code"
            description={`We couldn't find room ${code}. Double-check the code with the host — codes are 6 characters.`}
            action={
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => router.push('/auctions')}>Browse public auctions</Button>
                <Button onClick={() => router.push('/play#join')}>Try another code</Button>
              </div>
            }
          />
        ) : fatal.code === 'ROOM_CLOSED' ? (
          <EmptyState
            icon={Lock}
            title="Room is closed"
            description={fatal.message || `Room ${code} has been closed by the host.`}
            action={
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => router.push('/auctions')}>Browse public auctions</Button>
                <Button onClick={() => router.push('/play#join')}>Try another code</Button>
              </div>
            }
          />
        ) : fatal.code === 'PRIVATE_ROOM' ? (
          <EmptyState
            icon={Lock}
            title="This is a private room"
            description="You need an invite from the host. Ask them for the room code or invite link."
            action={<Button onClick={() => router.push('/play#join')}>Enter a code</Button>}
          />
        ) : (
          <EmptyState
            icon={WifiOff}
            title="Can't reach the auction engine"
            description={fatal.message}
            action={<Button onClick={() => router.refresh()}>Reload</Button>}
          />
        )}
      </main>
    )
  }

  if (!snapshot) {
    return (
      <main id="main" className="flex-1 grid place-items-center px-4">
        <div className="text-center space-y-3 max-w-sm">
          <Loader2 className="mx-auto size-8 animate-spin text-primary" />
          <p className="font-display font-semibold text-lg">Entering the arena…</p>
          <p className="text-sm text-muted-foreground">Room {code}</p>
          {slowEnter && (
            <p className="text-xs text-muted-foreground/80">
              Waking up the live auction server — free hosting can take up to 50s on the first load.
            </p>
          )}
        </div>
      </main>
    )
  }

  const live = snapshot.room.status === 'LIVE' || snapshot.room.status === 'PAUSED'
  const runtime = snapshot.runtime

  return (
    <>
      <RoomHeader
        snapshot={snapshot}
        connection={connection}
        isHost={isHost}
        onClose={handleClose}
        onKick={(pid) => void wrap(actions.kick(pid), 'Participant removed')}
        onLeave={() => void handleLeave()}
        onReport={() => setReportOpen(true)}
        onPause={() => void wrap(actions.pause())}
        onResume={() => void wrap(actions.resume())}
        onSkipLot={() => void wrap(actions.skipLot(), 'Lot skipped')}
      />

      {/* reconnecting strip */}
      <AnimatePresence>
        {connection === 'reconnecting' && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden bg-gold/10 border-b border-gold/30"
          >
            <p className="px-4 py-2 text-center text-sm text-gold flex items-center justify-center gap-2">
              <WifiOff className="size-4" /> Connection wobbled — resyncing with the auction engine…
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <main id="main" className="flex-1 w-full">
        {snapshot.room.status === 'LOBBY' && (
          <LobbyView
            snapshot={snapshot}
            onSelectTeam={handleSelectTeam}
            onStart={handleStart}
            onJoinAs={handleJoinAs}
            onKick={async (pid) => { await wrap(actions.kick(pid), 'Participant removed') }}
            onToggleReady={async () => { await actions.toggleReady() }}
            onUpdateRules={actions.updateRules}
          />
        )}

        {live && runtime && (
          <div className="mx-auto w-full max-w-[1600px] px-3 sm:px-6 py-4 sm:py-6">
            {isDesktop ? (
              <div className="grid grid-cols-[minmax(280px,340px)_minmax(0,1fr)_minmax(280px,340px)] gap-5 items-start">
                <div className="space-y-5 sticky top-[76px] max-h-[calc(100vh-96px)] grid rows-[auto_minmax(0,1fr)]">
                  <Timeline snapshot={snapshot} />
                  <ChatPanel snapshot={snapshot} onSend={(t) => wrap(actions.sendChat(t))} />
                </div>

                <div className="space-y-5 min-w-0">
                  <AnimatePresence mode="wait" initial={false}>
                    {runtime.player && (
                      <Spotlight
                        key={runtime.player.id}
                        player={runtime.player}
                        activeSetName={runtime.activeSet?.name}
                        activeSetOrder={runtime.activeSetOrder}
                      />
                    )}
                  </AnimatePresence>
                  <BidStage
                    runtime={runtime}
                    snapshot={snapshot}
                    serverOffset={serverOffset}
                    soundOn={soundEffects}
                    onBid={actions.bid}
                  />
                  {runtime.lot && <BidLadder runtime={runtime} snapshot={snapshot} />}
                </div>

                <div className="sticky top-[76px] max-h-[calc(100vh-96px)] overflow-y-auto scroll-thin pr-0.5">
                  <TeamsRail snapshot={snapshot} />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <AnimatePresence mode="wait" initial={false}>
                  {runtime.player && (
                    <Spotlight
                      key={runtime.player.id}
                      player={runtime.player}
                      activeSetName={runtime.activeSet?.name}
                      activeSetOrder={runtime.activeSetOrder}
                    />
                  )}
                </AnimatePresence>
                <BidStage
                  runtime={runtime}
                  snapshot={snapshot}
                  serverOffset={serverOffset}
                  soundOn={soundEffects}
                  onBid={actions.bid}
                />
                {runtime.lot && <BidLadder runtime={runtime} snapshot={snapshot} />}
                <Tabs defaultValue="squad" className="w-full">
                  <TabsList className="grid w-full grid-cols-3 h-10">
                    <TabsTrigger value="squad" className="text-xs sm:text-sm">Squads & teams</TabsTrigger>
                    <TabsTrigger value="lots" className="text-xs sm:text-sm">Lots</TabsTrigger>
                    <TabsTrigger value="chat" className="text-xs sm:text-sm">Chat</TabsTrigger>
                  </TabsList>
                  <TabsContent value="squad" className="mt-3">
                    <TeamsRail snapshot={snapshot} />
                  </TabsContent>
                  <TabsContent value="lots" className="mt-3">
                    <Timeline snapshot={snapshot} />
                  </TabsContent>
                  <TabsContent value="chat" className="mt-3">
                    <ChatPanel snapshot={snapshot} onSend={(t) => wrap(actions.sendChat(t))} />
                  </TabsContent>
                </Tabs>
              </div>
            )}
          </div>
        )}

        {snapshot.room.status === 'COMPLETED' && (
          <div className="mx-auto max-w-xl px-4 py-16 text-center">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
              <Trophy className="mx-auto size-14 text-gold" />
              <h2 className="mt-4 font-display text-3xl font-bold">The hammer is down.</h2>
              <p className="mt-2 text-muted-foreground">
                {snapshot.room.name} is complete.{' '}
                {snapshot.lots.filter((l) => l.status === 'SOLD').length}{' '}
                {snapshot.lots.filter((l) => l.status === 'SOLD').length === 1 ? 'player' : 'players'} found homes.
              </p>
              <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                <Button size="lg" asChild>
                  <Link href={`/results/${code}`}>
                    View results <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href="/create">
                    <DoorOpen className="size-4" /> Host another
                  </Link>
                </Button>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">Taking you to the results in a few seconds…</p>
            </motion.div>
          </div>
        )}

        {snapshot.room.status === 'CLOSED' && (
          <div className="mx-auto max-w-xl px-4 py-16 text-center">
            <DoorOpen className="mx-auto size-12 text-muted-foreground" />
            <h2 className="mt-4 font-display text-2xl font-bold">This room was closed by the host.</h2>
            <p className="mt-2 text-muted-foreground">Anything sold before closing is saved — check the results.</p>
            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              <Button size="lg" asChild>
                <Link href={`/results/${code}`}>View saved results</Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/play">Back to play</Link>
              </Button>
            </div>
          </div>
        )}
      </main>

      {/* closed veil */}
      <AnimatePresence>
        {closedReason && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-50 grid place-items-center bg-background/90 backdrop-blur p-4"
            role="alertdialog"
            aria-label="Room closed"
          >
            <div className="max-w-sm text-center space-y-4">
              <DoorOpen className="mx-auto size-10 text-muted-foreground" />
              <p className="font-display text-xl font-bold">{closedReason}</p>
              <p className="text-sm text-muted-foreground">The host ended this room for everyone.</p>
              <div className="flex gap-2 justify-center">
                <Button variant="outline" onClick={() => router.push('/auctions')}>Browse auctions</Button>
                <Button onClick={() => router.push('/play')}>Back to play</Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ReportDialog open={reportOpen} onOpenChange={setReportOpen} code={code} roomName={snapshot.room.name} />
    </>
  )
}
