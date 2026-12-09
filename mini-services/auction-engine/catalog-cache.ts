import type { Player, PlayerSet } from '@prisma/client'
import { db } from './db'
import { toFranchiseDTO, toPlayerDTO, toPlayerSetDTO } from './serialize'
import type { FranchiseDTO, PlayerDTO, PlayerSetDTO } from '../../shared/types'

export type CachedRawPlayer = Player & { set: PlayerSet | null }

const g = globalThis as unknown as {
  __puCatalogPlayers?: Map<string, PlayerDTO>
  __puCatalogFranchises?: Map<string, FranchiseDTO>
  __puCatalogSets?: PlayerSetDTO[] | null
  __puCatalogAllPlayers?: CachedRawPlayer[] | null
}

const playerCache = (g.__puCatalogPlayers ??= new Map<string, PlayerDTO>())
const franchiseCache = (g.__puCatalogFranchises ??= new Map<string, FranchiseDTO>())

export async function getCachedAllPlayersWithSet(): Promise<CachedRawPlayer[]> {
  if (g.__puCatalogAllPlayers && g.__puCatalogAllPlayers.length > 0) {
    return g.__puCatalogAllPlayers
  }
  const rows = await db.player.findMany({ include: { set: true } })
  g.__puCatalogAllPlayers = rows
  for (const r of rows) {
    if (!playerCache.has(r.id)) playerCache.set(r.id, toPlayerDTO(r))
  }
  return rows
}

export async function getCachedFranchises(ids: string[]): Promise<FranchiseDTO[]> {
  if (ids.length === 0) return []
  const missing = ids.filter((id) => !franchiseCache.has(id))
  if (missing.length > 0) {
    const rows = await db.franchise.findMany({ where: { id: { in: missing } } })
    for (const r of rows) franchiseCache.set(r.id, toFranchiseDTO(r))
  }
  return ids.map((id) => franchiseCache.get(id)).filter((f): f is FranchiseDTO => !!f)
}

export async function getCachedPlayersMap(ids: string[]): Promise<Map<string, PlayerDTO>> {
  const out = new Map<string, PlayerDTO>()
  if (ids.length === 0) return out
  const missing = ids.filter((id) => !playerCache.has(id))
  if (missing.length > 0) {
    const rows = await db.player.findMany({ where: { id: { in: missing } } })
    for (const r of rows) playerCache.set(r.id, toPlayerDTO(r))
  }
  for (const id of ids) {
    const dto = playerCache.get(id)
    if (dto) out.set(id, dto)
  }
  return out
}

export async function getCachedPlayerSets(): Promise<PlayerSetDTO[]> {
  if (g.__puCatalogSets && g.__puCatalogSets.length > 0) return g.__puCatalogSets
  const rows = await db.playerSet.findMany({ orderBy: { order: 'asc' } })
  const sets = rows.map(toPlayerSetDTO)
  g.__puCatalogSets = sets
  return sets
}
