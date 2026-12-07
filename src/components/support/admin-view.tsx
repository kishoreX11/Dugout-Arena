'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Ban,
  Check,
  Flag,
  Globe,
  Loader2,
  Lock,
  LockKeyhole,
  LogOut,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import type { AuctionFormat, RoomStatus } from '@shared/types'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusPill } from '@/components/ui-bits'
import { PriceTag } from '@/components/price'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { apiGet, apiPost } from '@/components/flows/api'

// ── API row shapes (mirrored from /api/admin/*) ──────────────────────────────

interface AdminRoomRow {
  code: string
  name: string
  status: RoomStatus
  format: AuctionFormat
  isPublic: boolean
  hostName: string
  participantCount: number
  createdAt: number
  lotCount: number
  soldCount: number
  totalSpend: number
}

interface AdminReportRow {
  id: string
  roomCode: string
  roomName: string
  reporterSessionId: string
  reason: string
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED'
  createdAt: number
}

type Phase = 'checking' | 'locked' | 'ready'

const DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: '2-digit',
})

const CLOSABLE: RoomStatus[] = ['LOBBY', 'LIVE', 'PAUSED']

const REPORT_BADGE: Record<AdminReportRow['status'], { label: string; className: string }> = {
  OPEN: { label: 'Open', className: 'border-primary/50 bg-primary/15 text-primary' },
  RESOLVED: { label: 'Resolved', className: 'border-success/50 bg-success/15 text-success' },
  DISMISSED: { label: 'Dismissed', className: 'border-border bg-muted text-muted-foreground' },
}

// ── view ─────────────────────────────────────────────────────────────────────

export function AdminView() {
  const [phase, setPhase] = useState<Phase>('checking')
  const [rooms, setRooms] = useState<AdminRoomRow[] | null>(null)
  const [reports, setReports] = useState<AdminReportRow[] | null>(null)
  const [roomsError, setRoomsError] = useState(false)
  const [reportsError, setReportsError] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [closingCode, setClosingCode] = useState<string | null>(null)

  // key form
  const [key, setKey] = useState('')
  const [unlocking, setUnlocking] = useState(false)

  const loadRooms = useCallback(async () => {
    const res = await apiGet<{ rooms: AdminRoomRow[] }>('/api/admin/rooms')
    if (res.ok) {
      setRooms(res.data.rooms)
      setRoomsError(false)
      return true
    }
    if (res.error.code === 'UNAUTHORIZED') {
      setPhase('locked')
      return false
    }
    setRoomsError(true)
    return false
  }, [])

  const loadReports = useCallback(async () => {
    const res = await apiGet<{ reports: AdminReportRow[] }>('/api/admin/reports')
    if (res.ok) {
      setReports(res.data.reports)
      setReportsError(false)
    } else {
      setReportsError(true)
    }
  }, [])

  // Probe with a real endpoint: 401 → locked, success → console.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const res = await apiGet<{ rooms: AdminRoomRow[] }>('/api/admin/rooms')
      if (cancelled) return
      if (res.ok) {
        setRooms(res.data.rooms)
        setPhase('ready')
        void loadReports()
      } else {
        // Unauthorized (or offline) — the sign-in card is the honest fallback.
        setPhase('locked')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loadReports])

  async function unlock(e: React.FormEvent) {
    e.preventDefault()
    if (!key.trim() || unlocking) return
    setUnlocking(true)
    const res = await apiPost<{ unlocked: boolean }>('/api/admin/login', { key: key.trim() })
    setUnlocking(false)
    if (res.ok) {
      setKey('')
      setPhase('ready')
      toast.success('Moderation desk unlocked')
      setRefreshing(true)
      await Promise.all([loadRooms(), loadReports()])
      setRefreshing(false)
    } else {
      toast.error(res.error.message)
    }
  }

  async function signOut() {
    await apiPost('/api/admin/logout', {})
    setPhase('locked')
    setRooms(null)
    setReports(null)
    toast('Signed out of the moderation desk')
  }

  async function refreshAll() {
    setRefreshing(true)
    await Promise.all([loadRooms(), loadReports()])
    setRefreshing(false)
  }

  async function closeRoom(code: string, name: string) {
    setClosingCode(code)
    const res = await apiPost<{ code: string; status: string }>(`/api/admin/rooms/${code}/close`, {})
    setClosingCode(null)
    if (res.ok) {
      toast.success(`Room “${name}” closed — connected bidders will be shown out`)
      await loadRooms()
    } else {
      toast.error(res.error.message)
    }
  }

  async function actOnReport(id: string, action: 'resolve' | 'dismiss') {
    const res = await apiPost<{ id: string; status: string }>(`/api/admin/reports/${id}`, { action })
    if (res.ok) {
      toast.success(action === 'resolve' ? 'Report resolved' : 'Report dismissed')
      await loadReports()
    } else {
      toast.error(res.error.message)
    }
  }

  const liveCount = rooms?.filter((r) => r.status === 'LIVE').length ?? 0
  const openReports = reports?.filter((r) => r.status === 'OPEN').length ?? 0

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow text-primary">Moderation desk</p>
          <h1 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Admin console
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every room in the building — private ones included — and the report queue.
          </p>
        </div>
        {phase === 'ready' && (
          <Button variant="outline" onClick={() => void refreshAll()} disabled={refreshing}>
            <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} aria-hidden="true" />
            Refresh
          </Button>
        )}
      </div>

      <div className="mt-8">
        {phase === 'checking' ? (
          <div className="space-y-3" role="status" aria-label="Checking moderation access">
            <Skeleton className="h-64 rounded-xl" />
          </div>
        ) : phase === 'locked' ? (
          /* ── Sign-in card ─────────────────────────────────────────────── */
          <div className="mx-auto max-w-md rounded-xl border bg-card p-6 sm:p-8">
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary">
              <LockKeyhole className="size-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-display text-xl font-bold">Key required</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              This console is restricted to moderators. Enter the moderation key to unlock it.
            </p>
            <form onSubmit={unlock} className="mt-6 space-y-3" noValidate>
              <div className="space-y-2">
                <Label htmlFor="admin-key">Moderation key</Label>
                <Input
                  id="admin-key"
                  type="password"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  autoComplete="off"
                  placeholder="••••••••••••"
                  className="h-11"
                  aria-describedby="admin-key-help"
                />
                <p id="admin-key-help" className="text-xs text-muted-foreground">
                  Moderation is server-authorized; this key is set via the ADMIN_KEY environment
                  variable.
                </p>
              </div>
              <Button type="submit" className="w-full h-11" disabled={!key.trim() || unlocking}>
                {unlocking ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LockKeyhole className="size-4" aria-hidden="true" />
                )}
                Unlock
              </Button>
            </form>
          </div>
        ) : (
          /* ── Console ──────────────────────────────────────────────────── */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <ShieldCheck className="size-4 text-success" aria-hidden="true" />
                Unlocked for this browser (12 h) — moderation is server-authorized.
              </p>
              <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </Button>
            </div>

            <Tabs defaultValue="rooms">
              <TabsList className="w-full sm:w-auto">
                <TabsTrigger value="rooms" className="gap-2">
                  Rooms
                  <span className="rounded-full bg-muted px-1.5 text-xs font-semibold tnum">
                    {rooms?.length ?? 0}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="reports" className="gap-2">
                  Reports
                  {openReports > 0 && (
                    <span className="rounded-full bg-primary/20 px-1.5 text-xs font-semibold text-primary tnum">
                      {openReports}
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>

              {/* ── Rooms tab ─────────────────────────────────────────── */}
              <TabsContent value="rooms" className="mt-4">
                {liveCount > 0 && (
                  <p className="mb-3 flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2 text-sm">
                    <TriangleAlert className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span className="tnum font-semibold">{liveCount}</span> room
                    {liveCount === 1 ? ' is' : 's are'} live right now.
                  </p>
                )}
                {rooms === null ? (
                  <div className="space-y-2" role="status" aria-label="Loading rooms">
                    {[0, 1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-14 rounded-xl" />
                    ))}
                  </div>
                ) : roomsError ? (
                  <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
                    Couldn't load rooms.
                    <Button variant="outline" size="sm" className="ml-2" onClick={() => void loadRooms()}>
                      Try again
                    </Button>
                  </div>
                ) : rooms.length === 0 ? (
                  <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
                    No rooms exist yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border bg-card scroll-thin">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Room</TableHead>
                          <TableHead className="hidden md:table-cell">Status</TableHead>
                          <TableHead className="hidden lg:table-cell">Format</TableHead>
                          <TableHead className="hidden sm:table-cell">Visibility</TableHead>
                          <TableHead className="hidden md:table-cell">Host</TableHead>
                          <TableHead className="text-right">Teams</TableHead>
                          <TableHead className="hidden text-right sm:table-cell">Lots</TableHead>
                          <TableHead className="hidden text-right xl:table-cell">Spend</TableHead>
                          <TableHead className="hidden text-right lg:table-cell">Created</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {rooms.map((room) => (
                          <TableRow key={room.code}>
                            <TableCell>
                              <div className="min-w-36">
                                <p className="truncate font-medium">{room.name}</p>
                                <p className="font-display text-xs font-semibold tracking-[0.2em] text-muted-foreground tnum">
                                  {room.code}
                                </p>
                                <div className="mt-1 md:hidden">
                                  <StatusPill status={room.status} />
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="hidden md:table-cell">
                              <StatusPill status={room.status} />
                            </TableCell>
                            <TableCell className="hidden font-condensed text-xs uppercase tracking-wider text-muted-foreground lg:table-cell">
                              {room.format}
                            </TableCell>
                            <TableCell className="hidden sm:table-cell">
                              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                {room.isPublic ? (
                                  <>
                                    <Globe className="size-3.5" aria-hidden="true" /> Public
                                  </>
                                ) : (
                                  <>
                                    <Lock className="size-3.5" aria-hidden="true" /> Private
                                  </>
                                )}
                              </span>
                            </TableCell>
                            <TableCell className="hidden max-w-32 truncate text-muted-foreground md:table-cell">
                              {room.hostName}
                            </TableCell>
                            <TableCell className="text-right tnum">{room.participantCount}</TableCell>
                            <TableCell className="hidden text-right text-muted-foreground tnum sm:table-cell">
                              {room.soldCount}
                              <span className="text-muted-foreground/60">/{room.lotCount}</span>
                            </TableCell>
                            <TableCell className="hidden xl:table-cell">
                              <PriceTag lakh={room.totalSpend} size="sm" />
                            </TableCell>
                            <TableCell className="hidden text-right text-muted-foreground tnum lg:table-cell">
                              {DATE_FMT.format(new Date(room.createdAt))}
                            </TableCell>
                            <TableCell className="text-right">
                              {CLOSABLE.includes(room.status) ? (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="text-destructive border-destructive/40 hover:border-destructive hover:bg-destructive/10"
                                    >
                                      <Ban className="size-3.5" aria-hidden="true" />
                                      <span className="hidden sm:inline">Close room</span>
                                      <span className="sm:hidden">Close</span>
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>
                                        Close “{room.name}” ({room.code})?
                                      </AlertDialogTitle>
                                      <AlertDialogDescription>
                                        The room will be marked CLOSED and everyone still connected
                                        will be shown out. Squads and history are kept. This cannot
                                        be undone.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Keep it running</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => void closeRoom(room.code, room.name)}
                                        className="bg-destructive text-white hover:bg-destructive/90"
                                      >
                                        {closingCode === room.code ? (
                                          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                                        ) : (
                                          <Ban className="size-4" aria-hidden="true" />
                                        )}
                                        Close room
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>

              {/* ── Reports tab ────────────────────────────────────────── */}
              <TabsContent value="reports" className="mt-4">
                {reports === null ? (
                  <div className="space-y-2" role="status" aria-label="Loading reports">
                    {[0, 1, 2].map((i) => (
                      <Skeleton key={i} className="h-20 rounded-xl" />
                    ))}
                  </div>
                ) : reportsError ? (
                  <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
                    Couldn't load reports.
                    <Button variant="outline" size="sm" className="ml-2" onClick={() => void loadReports()}>
                      Try again
                    </Button>
                  </div>
                ) : reports.length === 0 ? (
                  <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
                    No reports — a quiet night at the office.
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {reports.map((r) => {
                      const badge = REPORT_BADGE[r.status]
                      return (
                        <li
                          key={r.id}
                          className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <Flag className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <p className="truncate font-display font-semibold">{r.roomName}</p>
                              <span className="font-display text-xs font-semibold tracking-[0.2em] text-muted-foreground tnum">
                                {r.roomCode}
                              </span>
                              <Badge variant="outline" className={badge.className}>
                                {badge.label}
                              </Badge>
                            </div>
                            <p className="text-sm">{r.reason}</p>
                            <p className="text-xs text-muted-foreground tnum">
                              {DATE_FMT.format(new Date(r.createdAt))} · reporter session{' '}
                              <span className="font-mono text-[0.6875rem]">
                                {r.reporterSessionId.slice(0, 12)}…
                              </span>
                            </p>
                          </div>
                          {r.status === 'OPEN' ? (
                            <div className="flex shrink-0 gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => void actOnReport(r.id, 'dismiss')}
                              >
                                <X className="size-3.5" aria-hidden="true" />
                                Dismiss
                              </Button>
                              <Button size="sm" onClick={() => void actOnReport(r.id, 'resolve')}>
                                <Check className="size-3.5" aria-hidden="true" />
                                Resolve
                              </Button>
                            </div>
                          ) : (
                            <span className="shrink-0 self-center text-xs text-muted-foreground">
                              Handled
                            </span>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </TabsContent>
            </Tabs>

            <p className="text-xs text-muted-foreground">
              Moderation is server-authorized; the key is set via the ADMIN_KEY environment variable.
              Closing a room notifies everyone connected via the live engine.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
