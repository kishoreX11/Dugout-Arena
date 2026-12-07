import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

/**
 * Prisma 6's Rust query engine fails with P1001 when Neon's `channel_binding=require`
 * query param is present, and its default 5s connect_timeout can trip on Neon
 * scale-to-zero cold starts. Normalize safely while preserving `sslmode=require`.
 */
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

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

// WAL mode only applies to local SQLite file URLs (no-op on PostgreSQL).
if (process.env.DATABASE_URL?.startsWith('file:')) {
  db.$queryRawUnsafe('PRAGMA journal_mode=WAL;').catch(() => {})
}

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
