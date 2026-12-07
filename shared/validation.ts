/**
 * Dugout Arena — shared zod validation schemas used by BOTH the Next.js API routes
 * and the auction engine (import via relative path). Single source of truth.
 */

import { z } from 'zod'
import {
  BID_SECONDS_MAX,
  BID_SECONDS_MIN,
  CHAT_LEN_MAX,
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  EXTENSION_SECONDS_MAX,
  EXTENSION_SECONDS_MIN,
  FRANCHISE_MAX,
  FRANCHISE_MIN,
  NOMINATION_SECONDS_MAX,
  NOMINATION_SECONDS_MIN,
  OVERSEAS_MAX,
  OVERSEAS_MIN,
  POOL_MAX,
  POOL_MIN,
  PURSE_MAX,
  PURSE_MIN,
  REPORT_REASON_MAX,
  ROOM_NAME_MAX,
  ROOM_NAME_MIN,
  SQUAD_MAX,
  SQUAD_MIN,
} from './constants'

// ── Primitives ───────────────────────────────────────────────────────────────

const safeText = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[\p{L}\p{N}][\p{L}\p{N} .'\-]*$/u, 'Letters, numbers, spaces, apostrophes and hyphens only')

export const displayNameSchema = safeText(DISPLAY_NAME_MIN, DISPLAY_NAME_MAX)

export const roomNameSchema = safeText(ROOM_NAME_MIN, ROOM_NAME_MAX)

export const idempotencyKeySchema = z.string().trim().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/)

// ── Auth ─────────────────────────────────────────────────────────────────────

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters').max(72),
  displayName: displayNameSchema.optional(),
})

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1).max(72),
})

export const renameSchema = z.object({
  displayName: displayNameSchema,
})

// ── Room creation ────────────────────────────────────────────────────────────

export const bidTierSchema = z.object({
  upTo: z.number().int().min(10).max(100000),
  step: z.number().int().min(1).max(500),
})

export const ruleConfigSchema = z
  .object({
    purse: z.number().int().min(PURSE_MIN).max(PURSE_MAX),
    minSquad: z.number().int().min(SQUAD_MIN).max(SQUAD_MAX),
    maxSquad: z.number().int().min(SQUAD_MIN).max(SQUAD_MAX),
    maxOverseas: z.number().int().min(OVERSEAS_MIN).max(OVERSEAS_MAX),
    bidTiers: z.array(bidTierSchema).min(1).max(4),
    bidSeconds: z.number().int().min(BID_SECONDS_MIN).max(BID_SECONDS_MAX),
    extensionSeconds: z.number().int().min(EXTENSION_SECONDS_MIN).max(EXTENSION_SECONDS_MAX),
    nominationSeconds: z.number().int().min(NOMINATION_SECONDS_MIN).max(NOMINATION_SECONDS_MAX),
    allowSpectators: z.boolean(),
    spectatorChat: z.boolean(),
    enforceMinSquadReserve: z.boolean(),
    marqueeFirst: z.boolean(),
    retentionPolicy: z.enum(['NONE', 'OPTIONAL', 'PRESET']),
    maxRetentions: z.number().int().min(0).max(8),
    retentionReferenceSeason: z.number().int().min(2008).max(2025),
  })
  .refine((v) => v.maxSquad >= v.minSquad, {
    message: 'Max squad must be at least the min squad',
    path: ['maxSquad'],
  })
  .refine((v) => v.maxOverseas <= v.maxSquad, {
    message: 'Max overseas players cannot exceed max squad size',
    path: ['maxOverseas'],
  })
  .refine((v) => v.extensionSeconds <= v.bidSeconds, {
    message: 'Extension time cannot exceed base bidding time',
    path: ['extensionSeconds'],
  })

export const updateRulesSchema = z.object({
  rules: ruleConfigSchema,
})

export const createRoomSchema = z
  .object({
    name: roomNameSchema,
    isPublic: z.boolean(),
    format: z.enum(['MEGA', 'MINI']),
    franchiseKeys: z.array(z.string().trim().min(1)).min(FRANCHISE_MIN, `Pick at least ${FRANCHISE_MIN} teams`).max(FRANCHISE_MAX),
    poolSize: z.number().int().min(POOL_MIN).max(POOL_MAX),
    rules: ruleConfigSchema,
  })

export type CreateRoomInput = z.infer<typeof createRoomSchema>

// ── Socket payloads (engine-side validation) ─────────────────────────────────

export const joinRequestSchema = z.object({
  code: z.string().trim().toUpperCase().length(6),
  as: z.enum(['player', 'spectator']),
})

export const teamSelectSchema = z.object({ franchiseId: z.string().min(1).max(64) })

export const nominateSchema = z.object({ playerId: z.string().min(1).max(64) })

export const bidSchema = z.object({
  lotId: z.string().min(1).max(64),
  amount: z.number().int().min(1).max(100000),
  idempotencyKey: idempotencyKeySchema,
})

export const chatSchema = z.object({
  text: z.string().trim().min(1).max(CHAT_LEN_MAX),
})

export const kickSchema = z.object({ participantId: z.string().min(1).max(64) })

export const closeRoomSchema = z.object({
  reason: z.string().trim().max(200).optional(),
})

// ── Reports / admin ──────────────────────────────────────────────────────────

export const reportSchema = z.object({
  reason: z.string().trim().min(4).max(REPORT_REASON_MAX),
})

export const adminLoginSchema = z.object({
  key: z.string().min(1).max(128),
})
