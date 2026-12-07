import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['warn', 'error'],
  })

// WAL mode keeps concurrent readers happy while the auction engine writes.
// (PRAGMA returns a result row on SQLite — must use queryRaw, not executeRaw.)
db.$queryRawUnsafe('PRAGMA journal_mode=WAL;').catch(() => {})

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
