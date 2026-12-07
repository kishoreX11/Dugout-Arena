'use client'

import { useMemo, useState } from 'react'
import { Check, Copy, Crown, Eye, Gavel, Link2, Loader2, LogIn, Settings2, UserX, Users } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import type { Ack, FranchiseDTO, RoomSnapshotDTO, UpdateRulesInput } from '@shared/types'
import { formatPrice } from '@shared/rules'
import { FranchiseCrest } from '@/components/franchise-crest'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { NumberField, SwitchRow } from '@/components/flows/form-bits'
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

export function LobbyView({
  snapshot,
  onSelectTeam,
  onStart,
  onJoinAs,
  onKick,
  onToggleReady,
  onUpdateRules,
}: {
  snapshot: RoomSnapshotDTO
  onSelectTeam: (franchiseId: string) => Promise<void>
  onStart: () => Promise<void>
  onJoinAs: (as: 'player' | 'spectator') => Promise<void>
  onKick?: (participantId: string) => Promise<void>
  onToggleReady?: () => Promise<void>
  onUpdateRules?: (rules: UpdateRulesInput) => Promise<Ack>
}) {
  const { room, participants, franchises, myParticipantId } = snapshot
  const ruleProfile = room.ruleProfile
  // Truly-connected participant ids (players + spectators) for the live dots.
  const onlineIds = useMemo(() => {
    const ids = new Set<string>()
    for (const o of snapshot.presence?.online ?? []) ids.add(o.id)
    for (const w of snapshot.presence?.watching ?? []) ids.add(w.id)
    return ids
  }, [snapshot.presence])
  const me = participants.find((p) => p.id === myParticipantId) ?? null
  const isParticipant = !!me
  const isHost = me?.id === room.hostParticipantId

  const claimantByFranchise = useMemo(() => {
    const map = new Map<string, typeof participants[number]>()
    for (const p of participants) if (p.franchiseId) map.set(p.franchiseId, p)
    return map
  }, [participants])

  const claimedTeams = [...claimantByFranchise.values()].filter((p) => p).length
  const canStart = isHost && claimedTeams >= 2
  const openTeams = franchises.filter((f) => !claimantByFranchise.has(f.id)).length
  const readyCount = participants.filter((p) => p.franchiseId && p.isReady).length

  const [starting, setStarting] = useState(false)
  const [togglingReady, setTogglingReady] = useState(false)
  const [busyFranchise, setBusyFranchise] = useState<string | null>(null)
  const [switchTarget, setSwitchTarget] = useState<FranchiseDTO | null>(null)
  const [editRulesOpen, setEditRulesOpen] = useState(false)
  const [editingRules, setEditingRules] = useState<UpdateRulesInput | null>(null)
  const [savingRules, setSavingRules] = useState(false)

  function openEditRules() {
    setEditingRules({
      purse: ruleProfile.purse,
      minSquad: ruleProfile.minSquad,
      maxSquad: ruleProfile.maxSquad,
      maxOverseas: ruleProfile.maxOverseas,
      bidTiers: ruleProfile.bidTiers,
      bidSeconds: ruleProfile.bidSeconds,
      extensionSeconds: ruleProfile.extensionSeconds,
      nominationSeconds: ruleProfile.nominationSeconds,
      allowSpectators: ruleProfile.allowSpectators,
      spectatorChat: ruleProfile.spectatorChat,
      enforceMinSquadReserve: ruleProfile.enforceMinSquadReserve,
      marqueeFirst: ruleProfile.marqueeFirst,
    })
    setEditRulesOpen(true)
  }

  async function handleSaveRules() {
    if (!editingRules || !onUpdateRules) return
    setSavingRules(true)
    try {
      const res = await onUpdateRules(editingRules)
      if (!res.ok) {
        toast.error(res.error?.message ?? 'Failed to update rules')
      } else {
        toast.success('Auction settings updated')
        setEditRulesOpen(false)
      }
    } finally {
      setSavingRules(false)
    }
  }

  async function claim(f: FranchiseDTO) {
    setBusyFranchise(f.id)
    await onSelectTeam(f.id)
    setBusyFranchise(null)
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 py-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* ── left: share + franchises ─────────────────────────────────── */}
        <div className="space-y-6 min-w-0">
          <ShareCard code={room.code} />

          <section aria-labelledby="franchises-h">
            <div className="flex flex-wrap items-end justify-between gap-2 mb-3">
              <div>
                <h2 id="franchises-h" className="font-display text-xl font-bold">Claim your franchise</h2>
                <p className="text-sm text-muted-foreground">
                  {claimedTeams}/{franchises.length} claimed · {openTeams} open
                </p>
              </div>
              {me?.franchiseId && (
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Check className="size-3.5 text-success" /> You're seated
                  </span>
                  {onToggleReady && (
                    <Button
                      size="sm"
                      variant={me.isReady ? 'default' : 'outline'}
                      disabled={togglingReady}
                      className={cn(
                        'h-7 text-xs font-semibold px-2.5 transition-colors',
                        me.isReady && 'bg-success hover:bg-success/90 text-success-foreground'
                      )}
                      onClick={async () => {
                        setTogglingReady(true)
                        await onToggleReady()
                        setTogglingReady(false)
                      }}
                    >
                      {togglingReady ? (
                        <Loader2 className="size-3 animate-spin mr-1" />
                      ) : (
                        <Check className="size-3 mr-1" />
                      )}
                      {me.isReady ? 'Ready' : 'Ready up'}
                    </Button>
                  )}
                </div>
              )}
            </div>

            {!isParticipant && room.status === 'LOBBY' && (
              <div className="mb-4 flex flex-wrap gap-2 rounded-xl border border-primary/30 bg-primary/5 p-4">
                <p className="text-sm flex-1 min-w-48">
                  {openTeams > 0
                    ? 'You are watching this lobby. Join as a player to claim a franchise and bid.'
                    : 'All franchises are claimed — you can still watch the auction live.'}
                </p>
                {openTeams > 0 && (
                  <Button onClick={() => void onJoinAs('player')}>
                    <LogIn className="size-4" /> Join as player
                  </Button>
                )}
                {ruleProfile.allowSpectators && (
                  <Button variant="outline" onClick={() => void onJoinAs('spectator')}>
                    <Eye className="size-4" /> Watch as spectator
                  </Button>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {franchises.map((f) => {
                const claimant = claimantByFranchise.get(f.id)
                const mine = claimant?.id === myParticipantId
                const canClick =
                  room.status === 'LOBBY' &&
                  isParticipant &&
                  (me?.role === 'PLAYER' || me?.role === 'HOST') &&
                  !mine
                const busy = busyFranchise === f.id
                return (
                  <button
                    key={f.id}
                    disabled={!canClick || busy}
                    onClick={() => {
                      if (!canClick) return
                      if (me?.franchiseId) setSwitchTarget(f)
                      else void claim(f)
                    }}
                    className={cn(
                      'group relative rounded-xl border p-4 text-left transition-all',
                      mine
                        ? 'border-primary bg-primary/10'
                        : claimant
                          ? 'border-border bg-card opacity-80'
                          : 'border-dashed border-border bg-card/50 hover:border-primary/60 hover:bg-card hover:-translate-y-0.5',
                      !canClick && !mine && 'cursor-default',
                      canClick && 'cursor-pointer'
                    )}
                    aria-label={
                      mine ? `${f.name} — your team` : claimant ? `${f.name} — taken by ${claimant.displayName}` : `Claim ${f.name}`
                    }
                  >
                    <span
                      className="absolute inset-x-0 top-0 h-1 rounded-t-xl"
                      style={{ backgroundColor: f.primaryColor }}
                      aria-hidden="true"
                    />
                    <span className="flex items-start gap-3">
                      <FranchiseCrest franchise={f} size="lg" dimmed={!!claimant && !mine} />
                      <span className="min-w-0">
                        <span className="block font-display font-semibold leading-tight truncate">{f.name}</span>
                        <span className="block text-xs text-muted-foreground">{f.city}</span>
                        {mine && (
                          <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-primary/20 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-primary">
                            <Check className="size-3" /> Your team
                          </span>
                        )}
                        {claimant && !mine && (
                          <span className="mt-1.5 block text-xs text-muted-foreground truncate">
                            {claimant.id === room.hostParticipantId && <Crown className="mr-1 inline size-3 text-gold" />}
                            {claimant.displayName}
                          </span>
                        )}
                        {!claimant && <span className="mt-1.5 block text-xs font-medium text-primary">Open</span>}
                        {(() => {
                          const teamState = snapshot.teams?.find((t) => t.franchiseId === f.id)
                          if (!teamState || teamState.squad.length === 0) return null
                          return (
                            <span className="mt-1 block text-[0.6875rem] font-medium text-amber-400">
                              {teamState.squad.length} retained · {formatPrice(teamState.purseRemaining)} purse
                            </span>
                          )
                        })()}
                      </span>
                    </span>
                    {busy && (
                      <span className="absolute inset-0 rounded-xl bg-background/60 grid place-items-center">
                        <Loader2 className="size-5 animate-spin text-primary" />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </section>

          {/* start control */}
          {isHost && room.status === 'LOBBY' && (
            <Card className="border-primary/30 bg-primary/5">
              <CardContent className="flex flex-col sm:flex-row sm:items-center gap-4 p-5">
                <div className="flex-1 space-y-1">
                  <p className="font-display font-semibold text-lg">Start the auction</p>
                  <p className="text-sm text-muted-foreground">
                    {canStart
                      ? `${claimedTeams} franchises claimed (${readyCount} ready). The gavel drops the moment you start — latecomers can still spectate.`
                      : `You need at least 2 claimed franchises to start (${claimedTeams} claimed right now).`}
                  </p>
                </div>
                <Button
                  size="lg"
                  disabled={!canStart || starting}
                  className="font-condensed uppercase tracking-wider text-base"
                  onClick={async () => {
                    setStarting(true)
                    await onStart()
                    setStarting(false)
                  }}
                >
                  {starting ? <Loader2 className="size-4.5 animate-spin" /> : <Gavel className="size-4.5" />}
                  {starting ? 'Starting…' : 'Start auction'}
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        {/* ── right: participants + rules ──────────────────────────────── */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="size-4 text-primary" /> Participants
                <span className="ml-auto text-muted-foreground tnum text-sm font-normal">{participants.length}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ScrollArea className="max-h-72">
                <ul className="divide-y divide-border/70 px-4 pb-2">
                  {participants.map((p) => {
                    const f = franchises.find((x) => x.id === p.franchiseId)
                    const isOnline = onlineIds.has(p.id)
                    return (
                      <li key={p.id} className="flex items-center gap-3 py-2.5">
                        {f ? (
                          <FranchiseCrest franchise={f} size="sm" />
                        ) : (
                          <span className="grid size-7 place-items-center rounded-full bg-muted text-muted-foreground">
                            <Eye className="size-3.5" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium truncate flex items-center gap-1.5">
                            <span className="truncate">{p.displayName}</span>
                            {p.id === myParticipantId && <span className="text-xs text-primary shrink-0">(you)</span>}
                            {p.isReady && (
                              <span className="rounded bg-success/20 px-1.5 py-0.5 text-[0.625rem] font-semibold text-success shrink-0">
                                Ready
                              </span>
                            )}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {p.id === room.hostParticipantId ? 'Host' : p.role === 'SPECTATOR' ? 'Spectator' : 'Player'}
                            {f ? ` · ${f.shortName}` : ''}
                          </span>
                        </span>
                        {p.id === room.hostParticipantId && <Crown className="size-4 text-gold shrink-0" aria-label="Host" />}
                        {isHost && p.id !== me?.id && onKick && (
                          <button
                            type="button"
                            onClick={() => void onKick(p.id)}
                            className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0"
                            title={`Remove ${p.displayName}`}
                            aria-label={`Remove ${p.displayName}`}
                          >
                            <UserX className="size-3.5" />
                          </button>
                        )}
                        <span
                          className={cn('size-2 rounded-full shrink-0', isOnline ? 'bg-success' : 'bg-muted-foreground/50')}
                          title={isOnline ? 'Connected now' : 'Not connected'}
                        />
                      </li>
                    )
                  })}
                </ul>
              </ScrollArea>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <CardTitle className="text-base">Rules in play</CardTitle>
              {isHost && room.status === 'LOBBY' && onUpdateRules && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs text-muted-foreground hover:text-foreground"
                  onClick={openEditRules}
                >
                  <Settings2 className="size-3.5 mr-1" /> Edit
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <RuleRow label="Format" value={`${room.format === 'MEGA' ? 'Mega' : 'Mini'} auction`} />
              <RuleRow
                label="Retention"
                value={
                  ruleProfile.retentionPolicy === 'PRESET'
                    ? `IPL ${ruleProfile.retentionReferenceSeason ?? 2025} Preset`
                    : ruleProfile.retentionPolicy === 'OPTIONAL'
                    ? 'Custom / Optional'
                    : 'None (Clean slate)'
                }
              />
              <RuleRow label="Purse" value={formatPrice(ruleProfile.purse)} />
              <RuleRow label="Squad size" value={`${ruleProfile.minSquad}–${ruleProfile.maxSquad}`} />
              <RuleRow label="Overseas cap" value={`${ruleProfile.maxOverseas} max`} />
              <RuleRow
                label="Bid increments"
                value={ruleProfile.bidTiers.map((t, i) => `+${formatPrice(t.step)}${i < ruleProfile.bidTiers.length - 1 ? ` under ${formatPrice(t.upTo)}` : ' above'}`).join(', ')}
              />
              <RuleRow label="Clocks" value={`${ruleProfile.bidSeconds}s bid · ${ruleProfile.extensionSeconds}s extension`} />
              <RuleRow label="Spectators" value={ruleProfile.allowSpectators ? (ruleProfile.spectatorChat ? 'Welcome, chat on' : 'Welcome, no chat') : 'Off'} />
              <p className="pt-1 text-xs text-muted-foreground">
                Unsold players go home — everyone goes under the hammer exactly once.{' '}
                <a href="/rules" className="underline underline-offset-2 hover:text-foreground">Full rules</a>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* switch-team confirm */}
      <AlertDialog open={!!switchTarget} onOpenChange={(v) => !v && setSwitchTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Switch to {switchTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Your current franchise goes back into the pool and you take over {switchTarget?.name}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my team</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (switchTarget) void claim(switchTarget)
                setSwitchTarget(null)
              }}
            >
              Switch team
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit rules modal (host only) */}
      <Dialog open={editRulesOpen} onOpenChange={setEditRulesOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Customize {room.format === 'MEGA' ? 'Mega' : 'Mini'} Auction Settings</DialogTitle>
          </DialogHeader>
          {editingRules && (
            <div className="space-y-4 py-2 text-sm">
              <NumberField
                id="edit-purse"
                label="Franchise Purse (₹ Lakh)"
                hint="100 L = ₹1 Crore (e.g. 9000 for ₹90 Cr)"
                value={editingRules.purse}
                onChange={(v) => setEditingRules((r) => r ? { ...r, purse: v } : r)}
                min={600}
                max={20000}
              />
              <div className="grid grid-cols-2 gap-3">
                <NumberField
                  id="edit-min-squad"
                  label="Min Squad Size"
                  value={editingRules.minSquad}
                  onChange={(v) => setEditingRules((r) => r ? { ...r, minSquad: v } : r)}
                  min={4}
                  max={20}
                />
                <NumberField
                  id="edit-max-squad"
                  label="Max Squad Size"
                  value={editingRules.maxSquad}
                  onChange={(v) => setEditingRules((r) => r ? { ...r, maxSquad: v } : r)}
                  min={4}
                  max={20}
                />
              </div>
              <NumberField
                id="edit-max-overseas"
                label="Max Overseas Players"
                value={editingRules.maxOverseas}
                onChange={(v) => setEditingRules((r) => r ? { ...r, maxOverseas: v } : r)}
                min={2}
                max={12}
              />
              <div className="grid grid-cols-3 gap-2">
                <NumberField
                  id="edit-bid-sec"
                  label="Bid Timer (s)"
                  value={editingRules.bidSeconds}
                  onChange={(v) => setEditingRules((r) => r ? { ...r, bidSeconds: v } : r)}
                  min={8}
                  max={45}
                />
                <NumberField
                  id="edit-ext-sec"
                  label="Extension (s)"
                  value={editingRules.extensionSeconds}
                  onChange={(v) => setEditingRules((r) => r ? { ...r, extensionSeconds: v } : r)}
                  min={4}
                  max={20}
                />
                <NumberField
                  id="edit-nom-sec"
                  label="Nomination (s)"
                  value={editingRules.nominationSeconds}
                  onChange={(v) => setEditingRules((r) => r ? { ...r, nominationSeconds: v } : r)}
                  min={10}
                  max={60}
                />
              </div>
              <div className="space-y-2 pt-2 border-t border-border">
                <SwitchRow
                  id="edit-spectators"
                  label="Allow Spectators"
                  description="Anyone with the room link can watch the auction live."
                  checked={editingRules.allowSpectators}
                  onCheckedChange={(v) => setEditingRules((r) => r ? { ...r, allowSpectators: v } : r)}
                />
                <SwitchRow
                  id="edit-chat"
                  label="Spectator Chat"
                  description="Spectators can participate in the room chat."
                  checked={editingRules.spectatorChat}
                  disabled={!editingRules.allowSpectators}
                  onCheckedChange={(v) => setEditingRules((r) => r ? { ...r, spectatorChat: v } : r)}
                />
              </div>
            </div>
          )}
          <DialogFooter className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditRulesOpen(false)} disabled={savingRules}>
              Cancel
            </Button>
            <Button onClick={handleSaveRules} disabled={savingRules}>
              {savingRules ? <Loader2 className="size-4 animate-spin mr-1.5" /> : null}
              Save settings
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function RuleRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right">{value}</span>
    </div>
  )
}

function ShareCard({ code }: { code: string }) {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)

  async function copy(kind: 'code' | 'link') {
    try {
      const text = kind === 'code' ? code : `${window.location.origin}/room/${code}`
      await navigator.clipboard.writeText(text)
      setCopied(kind)
      toast.success(kind === 'code' ? 'Room code copied' : 'Invite link copied')
      setTimeout(() => setCopied(null), 1600)
    } catch {
      toast.error(`Could not copy — ${kind === 'code' ? `the code is ${code}` : 'copy the address bar URL'}`)
    }
  }

  return (
    <Card className="floodlight">
      <CardContent className="flex flex-col sm:flex-row sm:items-center gap-4 p-5">
        <div className="min-w-0">
          <p className="eyebrow text-primary">Invite your friends</p>
          <p className="font-display font-bold text-3xl tracking-[0.3em] tnum select-all">{code}</p>
          <p className="text-xs text-muted-foreground mt-1">Anyone with this code can join from the Play page.</p>
        </div>
        <div className="flex gap-2 sm:ml-auto shrink-0">
          <Button variant="outline" onClick={() => void copy('code')}>
            {copied === 'code' ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
            Code
          </Button>
          <Button onClick={() => void copy('link')}>
            {copied === 'link' ? <Check className="size-4 text-success" /> : <Link2 className="size-4" />}
            Invite link
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
