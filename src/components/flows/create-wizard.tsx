'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm, type FieldErrors } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { toast } from 'sonner'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Gavel,
  Globe,
  Loader2,
  Shield,
  TriangleAlert,
} from 'lucide-react'
import type { AuctionFormat, BidTier, FranchiseDTO } from '@shared/types'
import { AUCTION_MODES } from '@shared/modes'
import { createRoomSchema, type CreateRoomInput } from '@shared/validation'
import {
  BID_SECONDS_MAX,
  BID_SECONDS_MIN,
  EXTENSION_SECONDS_MAX,
  EXTENSION_SECONDS_MIN,
  FRANCHISE_MAX,
  FRANCHISE_MIN,
  NOMINATION_SECONDS_MAX,
  NOMINATION_SECONDS_MIN,
  OVERSEAS_MAX,
  OVERSEAS_MIN,
  POOL_MIN,
  PURSE_MAX,
  PURSE_MIN,
  ROOM_NAME_MAX,
  ROOM_NAME_MIN,
  SQUAD_MAX,
  SQUAD_MIN,
  TOTAL_PLAYERS_IN_CATALOG,
} from '@shared/constants'
import { formatPrice } from '@shared/rules'
import { cn } from '@/lib/utils'
import { warmAuctionEngine } from '@/lib/warm-engine'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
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
import { EmptyState, SectionHeading } from '@/components/ui-bits'
import { FranchiseCrest } from '@/components/franchise-crest'
import { apiGet, apiPost } from '@/components/flows/api'
import { NumberField, SwitchRow } from '@/components/flows/form-bits'

// ── Defaults (mirror the seeded Mega/Mini rule profiles) ─────────────────────

const RULE_DEFAULTS: Record<AuctionFormat, CreateRoomInput['rules']> = {
  MEGA: {
    purse: AUCTION_MODES.MEGA.defaultPurse,
    minSquad: AUCTION_MODES.MEGA.minSquad,
    maxSquad: AUCTION_MODES.MEGA.maxSquad,
    maxOverseas: AUCTION_MODES.MEGA.maxOverseas,
    bidTiers: AUCTION_MODES.MEGA.bidTiers,
    bidSeconds: AUCTION_MODES.MEGA.bidSeconds,
    extensionSeconds: AUCTION_MODES.MEGA.extensionSeconds,
    nominationSeconds: AUCTION_MODES.MEGA.nominationSeconds,
    allowSpectators: AUCTION_MODES.MEGA.allowSpectators,
    spectatorChat: AUCTION_MODES.MEGA.spectatorChat,
    enforceMinSquadReserve: AUCTION_MODES.MEGA.enforceMinSquadReserve,
    marqueeFirst: AUCTION_MODES.MEGA.marqueeFirst,
    retentionPolicy: 'NONE',
    maxRetentions: 6,
    retentionReferenceSeason: 2025,
  },
  MINI: {
    purse: AUCTION_MODES.MINI.defaultPurse,
    minSquad: AUCTION_MODES.MINI.minSquad,
    maxSquad: AUCTION_MODES.MINI.maxSquad,
    maxOverseas: AUCTION_MODES.MINI.maxOverseas,
    bidTiers: AUCTION_MODES.MINI.bidTiers,
    bidSeconds: AUCTION_MODES.MINI.bidSeconds,
    extensionSeconds: AUCTION_MODES.MINI.extensionSeconds,
    nominationSeconds: AUCTION_MODES.MINI.nominationSeconds,
    allowSpectators: AUCTION_MODES.MINI.allowSpectators,
    spectatorChat: AUCTION_MODES.MINI.spectatorChat,
    enforceMinSquadReserve: AUCTION_MODES.MINI.enforceMinSquadReserve,
    marqueeFirst: AUCTION_MODES.MINI.marqueeFirst,
    retentionPolicy: 'NONE',
    maxRetentions: 6,
    retentionReferenceSeason: 2025,
  },
}

const POOL_DEFAULTS: Record<AuctionFormat, number> = {
  MEGA: AUCTION_MODES.MEGA.defaultPoolSize,
  MINI: AUCTION_MODES.MINI.defaultPoolSize,
}

function defaultRules(format: AuctionFormat): CreateRoomInput['rules'] {
  return JSON.parse(JSON.stringify(RULE_DEFAULTS[format])) as CreateRoomInput['rules']
}

const STEPS = [
  { label: 'Basics' },
  { label: 'Franchises' },
  { label: 'Rules' },
  { label: 'Review & launch' },
] as const

const FORMAT_CARDS: { value: AuctionFormat; title: string; blurb: string; specs: string[] }[] = [
  {
    value: 'MEGA',
    title: AUCTION_MODES.MEGA.name,
    blurb: AUCTION_MODES.MEGA.shortDescription,
    specs: AUCTION_MODES.MEGA.specs,
  },
  {
    value: 'MINI',
    title: AUCTION_MODES.MINI.name,
    blurb: AUCTION_MODES.MINI.shortDescription,
    specs: AUCTION_MODES.MINI.specs,
  },
]

const VISIBILITY_CARDS = [
  { value: false, title: 'Private', icon: Shield, blurb: 'Invite-only. Share the 6-character code with your friends.' },
  { value: true, title: 'Public', icon: Globe, blurb: "Listed in Discover. Anyone can join while you're in the lobby." },
] as const

// ── Helpers ──────────────────────────────────────────────────────────────────

function fieldError(errors: FieldErrors<CreateRoomInput>, path: string): string | undefined {
  let node: unknown = errors
  for (const key of path.split('.')) {
    if (node && typeof node === 'object' && key in (node as Record<string, unknown>)) {
      node = (node as Record<string, unknown>)[key]
    } else {
      return undefined
    }
  }
  const msg = (node as { message?: unknown } | undefined)?.message
  return typeof msg === 'string' ? msg : undefined
}

function tiersSentence(tiers: BidTier[]): string {
  return tiers
    .map((t, i) =>
      i === tiers.length - 1 ? `then ₹${t.step} L beyond that` : `₹${t.step} L up to ${formatPrice(t.upTo)}`
    )
    .join(', ')
}

// ── The wizard ───────────────────────────────────────────────────────────────

export function CreateWizard({ initialFormat }: { initialFormat: AuctionFormat }) {
  const router = useRouter()
  const reduceMotion = useReducedMotion()
  const [step, setStep] = useState(0)
  const [maxStep, setMaxStep] = useState(0)
  const [direction, setDirection] = useState(1)
  const [franchises, setFranchises] = useState<FranchiseDTO[] | null>(null)
  const [franchisesError, setFranchisesError] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [pendingFormat, setPendingFormat] = useState<AuctionFormat | null>(null)

  const form = useForm<CreateRoomInput>({
    resolver: zodResolver(createRoomSchema),
    mode: 'onChange',
    defaultValues: {
      name: '',
      isPublic: false,
      format: initialFormat,
      franchiseKeys: [],
      poolSize: POOL_DEFAULTS[initialFormat],
      rules: defaultRules(initialFormat),
    },
  })

  // watch() is intentional: the wizard mirrors the form model on every keystroke
  // (controlled rendering), so React Compiler skipping memoization here is fine.
  // eslint-disable-next-line react-hooks/incompatible-library
  const values = form.watch()
  const errors = form.formState.errors

  /** Set a rules number and clear its manual error as soon as it is editable again. */
  function setRuleNumber(
    path: 'rules.purse' | 'rules.minSquad' | 'rules.maxSquad' | 'rules.maxOverseas' | 'rules.bidSeconds' | 'rules.extensionSeconds' | 'rules.nominationSeconds',
    v: number
  ) {
    form.setValue(path, v, { shouldValidate: false })
    if (Number.isFinite(v)) form.clearErrors(path)
  }

  const loadFranchises = useCallback(async () => {
    const res = await apiGet<{ franchises: FranchiseDTO[] }>('/api/franchises')
    if (res.ok) {
      setFranchises(res.data.franchises)
      setFranchisesError(false)
    } else {
      setFranchisesError(true)
    }
  }, [])

  useEffect(() => {
    warmAuctionEngine()
    if (franchises === null && !franchisesError) void loadFranchises()
    // Mount-only fetch: franchises never change mid-session.
  }, [])

  // ── Navigation ────────────────────────────────────────────────────────────
  function goTo(n: number) {
    setDirection(n >= step ? 1 : -1)
    setStep(n)
  }

  function next() {
    const okStep = validateStep(step)
    if (!okStep) return
    const n = Math.min(step + 1, STEPS.length - 1)
    setMaxStep((m) => Math.max(m, n))
    goTo(n)
  }

  function back() {
    goTo(Math.max(0, step - 1))
  }

  // ── Per-step validation with friendly messages ────────────────────────────
  function validateStep(s: number): boolean {
    const v = form.getValues()

    if (s === 0) {
      const name = v.name.trim()
      let ok = true
      if (name.length < ROOM_NAME_MIN || name.length > ROOM_NAME_MAX) {
        form.setError('name', { type: 'manual', message: `Give it a name of ${ROOM_NAME_MIN}–${ROOM_NAME_MAX} characters` })
        ok = false
      } else if (!/^[\p{L}\p{N}][\p{L}\p{N} .'\-]*$/u.test(name)) {
        form.setError('name', { type: 'manual', message: 'Letters, numbers, spaces, apostrophes and hyphens only' })
        ok = false
      } else {
        form.clearErrors('name')
      }
      return ok
    }

    if (s === 1) {
      if (v.franchiseKeys.length < FRANCHISE_MIN) {
        form.setError('franchiseKeys', {
          type: 'manual',
          message: `Pick at least ${FRANCHISE_MIN} franchises — more teams, better bidding wars`,
        })
        toast.error(`Pick at least ${FRANCHISE_MIN} franchises to continue`)
        return false
      }
      form.clearErrors('franchiseKeys')
      return true
    }

    if (s === 2) {
      const r = v.rules
      let ok = true
      const int = (x: number) => Number.isInteger(x)

      if (!int(r.purse) || r.purse < PURSE_MIN || r.purse > PURSE_MAX) {
        form.setError('rules.purse', { type: 'manual', message: `Purse must be ${PURSE_MIN}–${PURSE_MAX} lakh (₹6 Cr – ₹200 Cr)` })
        ok = false
      } else form.clearErrors('rules.purse')

      if (!int(r.minSquad) || r.minSquad < SQUAD_MIN || r.minSquad > SQUAD_MAX) {
        form.setError('rules.minSquad', { type: 'manual', message: `Min squad must be ${SQUAD_MIN}–${SQUAD_MAX} players` })
        ok = false
      } else form.clearErrors('rules.minSquad')

      if (!int(r.maxSquad) || r.maxSquad < SQUAD_MIN || r.maxSquad > SQUAD_MAX) {
        form.setError('rules.maxSquad', { type: 'manual', message: `Max squad must be ${SQUAD_MIN}–${SQUAD_MAX} players` })
        ok = false
      } else if (int(r.minSquad) && r.maxSquad < r.minSquad) {
        form.setError('rules.maxSquad', { type: 'manual', message: 'Max squad must be at least the min squad' })
        ok = false
      } else form.clearErrors('rules.maxSquad')

      if (!int(r.maxOverseas) || r.maxOverseas < OVERSEAS_MIN || r.maxOverseas > OVERSEAS_MAX) {
        form.setError('rules.maxOverseas', { type: 'manual', message: `Max overseas must be ${OVERSEAS_MIN}–${OVERSEAS_MAX} players` })
        ok = false
      } else form.clearErrors('rules.maxOverseas')

      let tiersOk = true
      let lastUpTo = 0
      for (const t of r.bidTiers) {
        if (!int(t.upTo) || t.upTo < 10 || t.upTo > 100000 || !int(t.step) || t.step < 1 || t.step > 500 || t.upTo <= lastUpTo) {
          tiersOk = false
          break
        }
        lastUpTo = t.upTo
      }
      if (!tiersOk) {
        form.setError('rules.bidTiers', {
          type: 'manual',
          message: 'Tiers must climb: each price cap (10–100000 L) higher than the last, with a raise of 1–500 L',
        })
        ok = false
      } else form.clearErrors('rules.bidTiers')

      if (!int(r.bidSeconds) || r.bidSeconds < BID_SECONDS_MIN || r.bidSeconds > BID_SECONDS_MAX) {
        form.setError('rules.bidSeconds', { type: 'manual', message: `Bid timer must be ${BID_SECONDS_MIN}–${BID_SECONDS_MAX}s` })
        ok = false
      } else form.clearErrors('rules.bidSeconds')

      if (!int(r.extensionSeconds) || r.extensionSeconds < EXTENSION_SECONDS_MIN || r.extensionSeconds > EXTENSION_SECONDS_MAX) {
        form.setError('rules.extensionSeconds', { type: 'manual', message: `Extension must be ${EXTENSION_SECONDS_MIN}–${EXTENSION_SECONDS_MAX}s` })
        ok = false
      } else form.clearErrors('rules.extensionSeconds')

      if (!int(r.nominationSeconds) || r.nominationSeconds < NOMINATION_SECONDS_MIN || r.nominationSeconds > NOMINATION_SECONDS_MAX) {
        form.setError('rules.nominationSeconds', { type: 'manual', message: `Nomination window must be ${NOMINATION_SECONDS_MIN}–${NOMINATION_SECONDS_MAX}s` })
        ok = false
      } else form.clearErrors('rules.nominationSeconds')

      if (
        int(r.minSquad) &&
        int(r.maxSquad) &&
        r.minSquad > v.franchiseKeys.length * r.maxSquad
      ) {
        form.setError('rules.minSquad', {
          type: 'manual',
          message: `${v.franchiseKeys.length} teams × ${r.maxSquad} slots isn't enough to fill every minimum squad — add teams or lower the min`,
        })
        ok = false
      }

      if (!ok) toast.error('A couple of numbers need fixing — see the highlighted fields')
      return ok
    }

    return true
  }

  // ── Format switching (resets rule defaults; confirms when touched) ────────
  function chooseFormat(f: AuctionFormat) {
    if (values.format === f || submitting) return
    const touched =
      JSON.stringify(values.rules) !== JSON.stringify(defaultRules(values.format)) ||
      values.poolSize !== POOL_DEFAULTS[values.format]
    if (touched) {
      setPendingFormat(f)
    } else {
      applyFormat(f)
    }
  }

  function applyFormat(f: AuctionFormat) {
    form.setValue('format', f)
    form.setValue('rules', defaultRules(f))
    form.setValue('poolSize', POOL_DEFAULTS[f])
    form.clearErrors('rules')
    setPendingFormat(null)
  }

  // ── Submit ────────────────────────────────────────────────────────────────
  const submit = form.handleSubmit(
    async (data) => {
      setSubmitting(true)
      const res = await apiPost<{ code: string }>('/api/rooms', data)
      if (res.ok) {
        toast.success('Auction created — opening your lobby')
        router.push(`/room/${res.data.code}`)
      } else {
        toast.error(res.error.message)
        setSubmitting(false)
      }
    },
    (errs) => {
      const first = Object.keys(errs)[0] ?? ''
      const stepOf = first.startsWith('rules') ? 2 : first === 'franchiseKeys' ? 1 : first === 'poolSize' ? 3 : 0
      goTo(stepOf)
      toast.error('A few fields need attention before launch — take a step back')
    }
  )

  // ── Derived review data ───────────────────────────────────────────────────
  const r = values.rules
  const selectedFranchises = useMemo(
    () => (franchises ?? []).filter((f) => values.franchiseKeys.includes(f.key)),
    [franchises, values.franchiseKeys]
  )

  const optionsSummary = [
    r.allowSpectators ? `Spectators welcome${r.spectatorChat ? ' — chat on' : ''}` : 'Spectators off',
    r.enforceMinSquadReserve ? 'Min-squad purse reserve on' : 'No purse reserve',
    r.marqueeFirst ? 'Marquee names first' : 'Mixed draw order',
    r.retentionPolicy === 'PRESET'
      ? 'IPL 2025 Preset Retentions'
      : r.retentionPolicy === 'OPTIONAL'
      ? 'Custom Retentions'
      : 'No Retentions (Clean Slate)',
  ]

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <SectionHeading
        eyebrow="Commissioner's desk"
        title="Set up your auction"
        description="Four quick steps between you and the gavel. Everything is pre-filled with sensible defaults — tweak what you like."
      />

      {/* Stepper */}
      <nav aria-label="Auction setup progress" className="mt-8">
        <ol className="flex items-center gap-1 sm:gap-2">
          {STEPS.map((s, i) => {
            const done = i < step
            const current = i === step
            const reachable = i <= maxStep
            return (
              <li key={s.label} className="flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  onClick={() => reachable && goTo(i)}
                  disabled={!reachable || submitting}
                  aria-current={current ? 'step' : undefined}
                  className={cn(
                    'flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors',
                    reachable && !submitting ? 'cursor-pointer hover:bg-accent' : 'cursor-not-allowed'
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex size-7 shrink-0 items-center justify-center rounded-full border font-display text-xs font-bold',
                      done && 'border-primary bg-primary text-primary-foreground',
                      current && !done && 'border-primary text-primary',
                      !done && !current && 'border-border text-muted-foreground'
                    )}
                    aria-hidden="true"
                  >
                    {done ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={cn('font-medium', current ? 'text-foreground' : 'text-muted-foreground', !current && 'hidden sm:inline')}>
                    {s.label}
                  </span>
                </button>
                {i < STEPS.length - 1 && (
                  <span aria-hidden="true" className={cn('h-px w-4 sm:w-8', i < step ? 'bg-primary' : 'bg-border')} />
                )}
              </li>
            )
          })}
        </ol>
      </nav>

      {/* Step card */}
      <div className="mt-6 rounded-xl border border-border bg-card">
        <div className="p-5 sm:p-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, x: reduceMotion ? 0 : 24 * direction }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: reduceMotion ? 0 : -24 * direction }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            >
              {step === 0 && (
                <div className="space-y-8">
                  <div className="space-y-2">
                    <Label htmlFor="auction-name">Auction name</Label>
                    <Input
                      id="auction-name"
                      placeholder="Friday Night Mega"
                      maxLength={60}
                      autoComplete="off"
                      aria-invalid={fieldError(errors, 'name') ? true : undefined}
                      className="h-11"
                      {...form.register('name')}
                    />
                    {fieldError(errors, 'name') ? (
                      <p className="text-xs text-destructive">{fieldError(errors, 'name')}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {ROOM_NAME_MIN}–{ROOM_NAME_MAX} characters. This is what your friends see in the lobby — and in Discover, if you go public.
                      </p>
                    )}
                  </div>

                  <fieldset className="space-y-3">
                    <legend className="text-sm font-semibold">Visibility</legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {VISIBILITY_CARDS.map((v) => {
                        const selected = values.isPublic === v.value
                        return (
                          <button
                            key={v.title}
                            type="button"
                            onClick={() => form.setValue('isPublic', v.value)}
                            aria-pressed={selected}
                            className={cn(
                              'min-h-24 rounded-xl border p-4 text-left transition-colors',
                              selected ? 'border-primary bg-primary/5' : 'border-border hover:border-line-strong'
                            )}
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-2 font-display font-semibold">
                                <v.icon className="size-4 text-primary" aria-hidden="true" />
                                {v.title}
                              </span>
                              {selected && (
                                <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                  <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                                </span>
                              )}
                            </span>
                            <span className="mt-1.5 block text-sm leading-snug text-muted-foreground">{v.blurb}</span>
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>

                  <fieldset className="space-y-3">
                    <legend className="text-sm font-semibold">Format</legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {FORMAT_CARDS.map((f) => {
                        const selected = values.format === f.value
                        return (
                          <button
                            key={f.value}
                            type="button"
                            onClick={() => chooseFormat(f.value)}
                            aria-pressed={selected}
                            className={cn(
                              'rounded-xl border p-4 text-left transition-colors',
                              selected ? 'border-primary bg-primary/5' : 'border-border hover:border-line-strong'
                            )}
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className="font-display font-semibold">{f.title}</span>
                              {selected && (
                                <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                  <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                                </span>
                              )}
                            </span>
                            <span className="mt-1 block text-sm leading-snug text-muted-foreground">{f.blurb}</span>
                            <ul className="mt-3 space-y-1">
                              {f.specs.map((spec) => (
                                <li key={spec} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <Check className="size-3 text-primary" aria-hidden="true" />
                                  {spec}
                                </li>
                              ))}
                            </ul>
                          </button>
                        )
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Formats pre-fill the rules in step 3 with their defaults. Switching later re-applies that
                      format&rsquo;s defaults (we&rsquo;ll ask first if you have made tweaks).
                    </p>
                  </fieldset>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-semibold">Pick {FRANCHISE_MIN}–{FRANCHISE_MAX} franchises</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        These are the teams on the block — the more you add, the wilder the bidding wars.
                      </p>
                    </div>
                    {franchises && franchises.length > 0 && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          variant={values.franchiseKeys.length === Math.min(franchises.length, FRANCHISE_MAX) ? 'secondary' : 'outline'}
                          size="sm"
                          onClick={() => {
                            const maxSelectable = Math.min(franchises.length, FRANCHISE_MAX)
                            const allSelected = values.franchiseKeys.length === maxSelectable
                            form.setValue(
                              'franchiseKeys',
                              allSelected ? [] : franchises.slice(0, FRANCHISE_MAX).map((f) => f.key),
                              { shouldValidate: false }
                            )
                            form.clearErrors('franchiseKeys')
                          }}
                        >
                          {values.franchiseKeys.length === Math.min(franchises.length, FRANCHISE_MAX) ? 'Clear all' : 'Select all'}
                        </Button>
                      </div>
                    )}
                  </div>

                  {franchises === null && !franchisesError ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" role="status" aria-label="Loading franchises">
                      {Array.from({ length: 8 }).map((_, i) => (
                        <Skeleton key={i} className="h-32 rounded-xl" />
                      ))}
                    </div>
                  ) : franchisesError ? (
                    <EmptyState
                      icon={TriangleAlert}
                      title="Couldn't load franchises"
                      description="The crest rack is empty. Check your connection and try again."
                      action={
                        <Button variant="outline" onClick={() => void loadFranchises()}>
                          Try again
                        </Button>
                      }
                    />
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                        {franchises?.map((f) => {
                          const selected = values.franchiseKeys.includes(f.key)
                          return (
                            <button
                              key={f.key}
                              type="button"
                              onClick={() => {
                                const keys = values.franchiseKeys
                                form.setValue(
                                  'franchiseKeys',
                                  selected ? keys.filter((k) => k !== f.key) : [...keys, f.key],
                                  { shouldValidate: false }
                                )
                                form.clearErrors('franchiseKeys')
                              }}
                              aria-pressed={selected}
                              aria-label={`${f.name}, ${f.city}${selected ? ' — selected' : ''}`}
                              className={cn(
                                'relative flex min-h-32 flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-colors',
                                selected ? 'border-primary bg-primary/5' : 'border-border hover:border-line-strong'
                              )}
                            >
                              {selected && (
                                <span className="absolute right-2.5 top-2.5 inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                  <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                                </span>
                              )}
                              <FranchiseCrest franchise={f} size="md" />
                              <span>
                                <span className="block text-sm font-semibold leading-tight">{f.name}</span>
                                <span className="mt-0.5 block text-xs text-muted-foreground">{f.city}</span>
                              </span>
                              <span
                                className="mt-auto h-1 w-10 rounded-full"
                                style={{ backgroundColor: f.primaryColor }}
                                aria-hidden="true"
                              />
                            </button>
                          )
                        })}
                      </div>
                      <p className={cn('text-sm', fieldError(errors, 'franchiseKeys') ? 'text-destructive' : 'text-muted-foreground')}>
                        {fieldError(errors, 'franchiseKeys') ??
                          `${values.franchiseKeys.length} of ${franchises?.length ?? 0} selected — pick between ${FRANCHISE_MIN} and ${FRANCHISE_MAX}.`}
                      </p>
                    </>
                  )}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-9">
                  <div>
                    <h3 className="font-display text-lg font-semibold">
                      Rules — {values.format === 'MEGA' ? 'Mega' : 'Mini'} defaults, yours to bend
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">Every field is pre-filled. Plain-language hints under each one.</p>
                  </div>

                  {/* Money & squads */}
                  <section className="space-y-4">
                    <h4 className="font-condensed text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                      Money &amp; squads
                    </h4>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <NumberField
                        id="rules-purse"
                        label="Purse"
                        prefix="₹"
                        suffix="L"
                        value={r.purse}
                        onChange={(v) => setRuleNumber('rules.purse', v)}
                        min={PURSE_MIN}
                        max={PURSE_MAX}
                        hint={`In lakh — ₹9,000 L = ₹90 Cr. Allowed: ${PURSE_MIN}–${PURSE_MAX}.`}
                        error={fieldError(errors, 'rules.purse')}
                      />
                      <NumberField
                        id="rules-overseas"
                        label="Max overseas"
                        suffix="players"
                        value={r.maxOverseas}
                        onChange={(v) => setRuleNumber('rules.maxOverseas', v)}
                        min={OVERSEAS_MIN}
                        max={OVERSEAS_MAX}
                        hint={`Overseas stars allowed per squad (${OVERSEAS_MIN}–${OVERSEAS_MAX}).`}
                        error={fieldError(errors, 'rules.maxOverseas')}
                      />
                      <NumberField
                        id="rules-min-squad"
                        label="Min squad"
                        suffix="players"
                        value={r.minSquad}
                        onChange={(v) => setRuleNumber('rules.minSquad', v)}
                        min={SQUAD_MIN}
                        max={SQUAD_MAX}
                        hint={`Every team must end with at least this many (${SQUAD_MIN}–${SQUAD_MAX}).`}
                        error={fieldError(errors, 'rules.minSquad')}
                      />
                      <NumberField
                        id="rules-max-squad"
                        label="Max squad"
                        suffix="players"
                        value={r.maxSquad}
                        onChange={(v) => setRuleNumber('rules.maxSquad', v)}
                        min={SQUAD_MIN}
                        max={SQUAD_MAX}
                        hint={`Squad slots per team (${SQUAD_MIN}–${SQUAD_MAX}). Must be at least the min.`}
                        error={fieldError(errors, 'rules.maxSquad')}
                      />
                    </div>
                  </section>

                  {/* Bid increments */}
                  <section className="space-y-4">
                    <div>
                      <h4 className="font-condensed text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                        Bid increments
                      </h4>
                      <p className="mt-1 text-sm text-muted-foreground">
                        While a bid is under the first number, the next bid must rise by the second. Editing re-prices the auction.
                      </p>
                    </div>
                    <div className="overflow-hidden rounded-xl border border-border">
                      <div className="grid grid-cols-2 gap-3 border-b border-border bg-muted/50 px-4 py-2.5 text-xs font-medium text-muted-foreground">
                        <span>When the bid is under</span>
                        <span>Bids rise by</span>
                      </div>
                      <div className="divide-y divide-border">
                        {r.bidTiers.map((t, i) => (
                          <div key={i} className="grid grid-cols-2 gap-3 px-4 py-3.5">
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
                              <Input
                                type="number"
                                inputMode="numeric"
                                min={10}
                                max={100000}
                                value={Number.isFinite(t.upTo) ? t.upTo : ''}
                                onChange={(e) => {
                                  const raw = e.target.value
                                  const n = raw === '' ? Number.NaN : Number(raw)
                                  const tiers = [...r.bidTiers]
                                  tiers[i] = { ...t, upTo: Number.isFinite(n) ? Math.trunc(n) : Number.NaN }
                                  form.setValue('rules.bidTiers', tiers, { shouldValidate: false })
                                  if (Number.isFinite(n)) form.clearErrors('rules.bidTiers')
                                }}
                                aria-label={`Tier ${i + 1} — bids under (lakh)`}
                                className="tnum pl-7 pr-10"
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">L</span>
                            </div>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
                              <Input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={500}
                                value={Number.isFinite(t.step) ? t.step : ''}
                                onChange={(e) => {
                                  const raw = e.target.value
                                  const n = raw === '' ? Number.NaN : Number(raw)
                                  const tiers = [...r.bidTiers]
                                  tiers[i] = { ...t, step: Number.isFinite(n) ? Math.trunc(n) : Number.NaN }
                                  form.setValue('rules.bidTiers', tiers, { shouldValidate: false })
                                  if (Number.isFinite(n)) form.clearErrors('rules.bidTiers')
                                }}
                                aria-label={`Tier ${i + 1} — bids rise by (lakh)`}
                                className="tnum pl-7 pr-10"
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">L</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    {fieldError(errors, 'rules.bidTiers') ? (
                      <p className="text-xs text-destructive">{fieldError(errors, 'rules.bidTiers')}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        The last row is the catch-all — it covers every price above the row before it.
                      </p>
                    )}
                  </section>

                  {/* Clocks */}
                  <section className="space-y-4">
                    <h4 className="font-condensed text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                      Clocks
                    </h4>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <NumberField
                        id="rules-bid-seconds"
                        label="Bid timer"
                        suffix="s"
                        value={r.bidSeconds}
                        onChange={(v) => setRuleNumber('rules.bidSeconds', v)}
                        min={BID_SECONDS_MIN}
                        max={BID_SECONDS_MAX}
                        hint={`Per bid (${BID_SECONDS_MIN}–${BID_SECONDS_MAX}s).`}
                        error={fieldError(errors, 'rules.bidSeconds')}
                      />
                      <NumberField
                        id="rules-extension-seconds"
                        label="Extension"
                        suffix="s"
                        value={r.extensionSeconds}
                        onChange={(v) => setRuleNumber('rules.extensionSeconds', v)}
                        min={EXTENSION_SECONDS_MIN}
                        max={EXTENSION_SECONDS_MAX}
                        hint={`Late bids add time (${EXTENSION_SECONDS_MIN}–${EXTENSION_SECONDS_MAX}s).`}
                        error={fieldError(errors, 'rules.extensionSeconds')}
                      />
                      <NumberField
                        id="rules-nomination-seconds"
                        label="Nomination window"
                        suffix="s"
                        value={r.nominationSeconds}
                        onChange={(v) => setRuleNumber('rules.nominationSeconds', v)}
                        min={NOMINATION_SECONDS_MIN}
                        max={NOMINATION_SECONDS_MAX}
                        hint={`Time to pick a player (${NOMINATION_SECONDS_MIN}–${NOMINATION_SECONDS_MAX}s).`}
                        error={fieldError(errors, 'rules.nominationSeconds')}
                      />
                    </div>
                  </section>

                  {/* Room options */}
                  <section className="space-y-4">
                    <h4 className="font-condensed text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                      Room options
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <SwitchRow
                        id="rules-allow-spectators"
                        label="Allow spectators"
                        description="Friends without a franchise can sit in and watch the auction."
                        checked={r.allowSpectators}
                        onCheckedChange={(v) => form.setValue('rules.allowSpectators', v)}
                      />
                      <SwitchRow
                        id="rules-spectator-chat"
                        label="Spectators can chat"
                        description="Let the peanut gallery talk in the room chat."
                        checked={r.spectatorChat}
                        disabled={!r.allowSpectators}
                        onCheckedChange={(v) => form.setValue('rules.spectatorChat', v)}
                      />
                      <SwitchRow
                        id="rules-reserve"
                        label="Min-squad purse reserve"
                        description="Blocks bids that would leave a team too poor to fill its minimum squad — keeps everyone competitive to the very end."
                        checked={r.enforceMinSquadReserve}
                        onCheckedChange={(v) => form.setValue('rules.enforceMinSquadReserve', v)}
                      />
                      <SwitchRow
                        id="rules-marquee-first"
                        label="Marquee players first"
                        description="The biggest names go under the hammer before everyone else."
                        checked={r.marqueeFirst}
                        onCheckedChange={(v) => form.setValue('rules.marqueeFirst', v)}
                      />

                      <div className="space-y-2 pt-3 border-t border-border/60">
                        <label className="text-sm font-semibold">Player Retention System</label>
                        <p className="text-xs text-muted-foreground">
                          Determine whether franchises start with retained players and reduced auction budgets.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1.5">
                          {[
                            { id: 'NONE', label: 'None', desc: 'Clean slate — all players available in the auction' },
                            { id: 'PRESET', label: 'IPL 2025 Preset', desc: 'Official historical rosters automatically retained' },
                            { id: 'OPTIONAL', label: 'Custom / Optional', desc: 'Configure retentions per team before bidding starts' },
                          ].map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => form.setValue('rules.retentionPolicy', opt.id as any)}
                              className={cn(
                                'rounded-xl border p-3 text-left transition-all',
                                (r.retentionPolicy ?? 'NONE') === opt.id
                                  ? 'border-primary bg-primary/10 shadow-sm'
                                  : 'border-border bg-card/60 hover:bg-card hover:border-border/80'
                              )}
                            >
                              <span className="block text-sm font-semibold">{opt.label}</span>
                              <span className="mt-1 block text-xs text-muted-foreground">{opt.desc}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-8">
                  {/* Pool size */}
                  <section className="space-y-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-semibold">Pool size</h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          How many players go under the hammer. A smaller pool means a faster night.
                        </p>
                      </div>
                      <p className="tnum font-display text-3xl font-bold">
                        {values.poolSize}
                        <span className="ml-1.5 text-sm font-medium text-muted-foreground">of {TOTAL_PLAYERS_IN_CATALOG}</span>
                      </p>
                    </div>
                    <Slider
                      min={POOL_MIN}
                      max={TOTAL_PLAYERS_IN_CATALOG}
                      step={1}
                      value={[values.poolSize]}
                      onValueChange={(v) => form.setValue('poolSize', v[0] ?? POOL_MIN, { shouldValidate: false })}
                      aria-label="Pool size in players"
                    />
                    <div className="flex justify-between text-xs text-muted-foreground tnum">
                      <span>{POOL_MIN} · quick fire</span>
                      <span>{TOTAL_PLAYERS_IN_CATALOG} · the full catalog</span>
                    </div>
                  </section>

                  {/* Summary */}
                  <section className="space-y-4 rounded-xl border border-border bg-surface-raised/40 p-5">
                    <h3 className="font-display text-lg font-semibold">The night in one card</h3>
                    <dl className="divide-y divide-border text-sm">
                      <ReviewRow label="Name">
                        <span className="font-display font-semibold">{values.name.trim() || '—'}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          We generate a 6-character join code the moment you launch.
                        </span>
                      </ReviewRow>
                      <ReviewRow label="Setup">
                        <div className="flex flex-wrap gap-2">
                          <Badge className="font-condensed uppercase tracking-wider">
                            {values.format === 'MEGA' ? 'Mega Auction' : 'Mini Auction'}
                          </Badge>
                          <Badge variant="outline" className="font-condensed uppercase tracking-wider">
                            {values.isPublic ? (
                              <>
                                <Globe className="size-3" aria-hidden="true" /> Public — in Discover
                              </>
                            ) : (
                              <>
                                <Shield className="size-3" aria-hidden="true" /> Private — code only
                              </>
                            )}
                          </Badge>
                        </div>
                      </ReviewRow>
                      <ReviewRow label="Money">
                        {formatPrice(r.purse)} purse · squads of {r.minSquad}–{r.maxSquad} · max {r.maxOverseas} overseas
                      </ReviewRow>
                      <ReviewRow label="Bidding">Bids rise {tiersSentence(r.bidTiers)}</ReviewRow>
                      <ReviewRow label="Clocks">
                        {r.bidSeconds}s per bid · {r.extensionSeconds}s extensions · {r.nominationSeconds}s to nominate
                      </ReviewRow>
                      <ReviewRow label="Pool">{values.poolSize} players under the hammer</ReviewRow>
                      <ReviewRow label="Options">{optionsSummary.join(' · ')}</ReviewRow>
                      <ReviewRow label="Franchises">
                        <span className="flex flex-wrap gap-2">
                          {selectedFranchises.map((f) => (
                            <span
                              key={f.key}
                              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium"
                            >
                              <FranchiseCrest franchise={f} size="sm" />
                              {f.name}
                            </span>
                          ))}
                        </span>
                        <span className="mt-1.5 block text-xs text-muted-foreground">
                          {values.franchiseKeys.length} teams on the block.
                        </span>
                      </ReviewRow>
                    </dl>
                  </section>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Bottom navigation */}
          <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-5">
            {step > 0 ? (
              <Button type="button" variant="ghost" onClick={back} disabled={submitting}>
                <ChevronLeft className="size-4" aria-hidden="true" />
                Back
              </Button>
            ) : (
              <span aria-hidden="true" />
            )}
            {step < STEPS.length - 1 ? (
              <Button type="button" onClick={next} disabled={submitting}>
                Next
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="button"
                size="lg"
                onClick={() => void submit()}
                disabled={submitting}
                className="font-condensed text-base uppercase tracking-wider"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Dropping the gavel…
                  </>
                ) : (
                  <>
                    <Gavel className="size-4" aria-hidden="true" />
                    Create auction
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Format-switch confirmation */}
      <AlertDialog open={pendingFormat !== null} onOpenChange={(v) => !v && setPendingFormat(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">
              Switch to {pendingFormat === 'MEGA' ? 'Mega' : 'Mini'} Auction?
            </AlertDialogTitle>
            <AlertDialogDescription>
              You have tweaked the rules. Switching formats resets the rules and pool size to the{' '}
              {pendingFormat === 'MEGA' ? 'Mega' : 'Mini'} defaults — your changes here won&rsquo;t be kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my tweaks</AlertDialogCancel>
            <AlertDialogAction onClick={() => pendingFormat && applyFormat(pendingFormat)}>
              Switch &amp; reset
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function ReviewRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:gap-6">
      <dt className="w-24 shrink-0 font-condensed text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  )
}
