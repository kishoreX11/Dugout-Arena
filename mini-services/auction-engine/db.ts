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

function normalizeDbUrl(url: string | undefined): string | undefined {
  if (!url || !url.startsWith('postgres')) return url
  try {
    const parsed = new URL(url)
    parsed.searchParams.delete('channel_binding')
    if (!parsed.searchParams.has('connect_timeout')) {
      parsed.searchParams.set('connect_timeout', '30')
    }
    if (parsed.hostname.includes('-pooler') && !parsed.searchParams.has('pgbouncer')) {
      parsed.searchParams.set('pgbouncer', 'true')
    }
    return parsed.toString()
  } catch {
    return url
  }
}

const datasourceUrl = normalizeDbUrl(process.env.DATABASE_URL)

export const db: PrismaClient =
  g.__puEnginePrisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
    log: ['warn', 'error'],
  })

g.__puEnginePrisma = db
