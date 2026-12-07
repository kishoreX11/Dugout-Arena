/**
 * Dugout Arena engine — Prisma client singleton.
 *
 * The engine is a separate process from the Next.js app but shares the same
 * SQLite database (see .env in this folder). The client is stashed on
 * globalThis so `bun --hot` reloads reuse the same connection pool instead of
 * leaking a new one per reload.
 */
import { PrismaClient } from '@prisma/client'

const g = globalThis as unknown as { __puEnginePrisma?: PrismaClient }

export const db: PrismaClient = g.__puEnginePrisma ?? new PrismaClient({ log: ['warn', 'error'] })

g.__puEnginePrisma = db
