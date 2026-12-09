import { upstreamFetch } from '@/lib/upstream'
import { readXmrFlag, readXmrPool, xmrSwapsOffered, type XmrPoolView } from '@/lib/xmr'

// THORNode, not Midgard: the pool status and the inbound halt flag live here.
const THORNODE = 'https://gateway.liquify.com/chain/thorchain_api/thorchain'
const TTL_MS = 30_000

let cache: { at: number; pool: XmrPoolView } | null = null

async function readJson(path: string): Promise<unknown | null> {
  const response = await upstreamFetch(`${THORNODE}${path}`, { signal: AbortSignal.timeout(8_000) }).catch(() => null)
  if (!response?.ok) return null
  return response.json().catch(() => null)
}

function asRows(body: unknown): Record<string, unknown>[] {
  const list = Array.isArray(body) ? body : body && typeof body === 'object' && Array.isArray((body as { pools?: unknown }).pools) ? (body as { pools: unknown[] }).pools : []
  return list.filter((row): row is Record<string, unknown> => !!row && typeof row === 'object')
}

function asMimir(body: unknown): Record<string, number> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {}
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(body)) {
    const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
    if (Number.isFinite(n)) out[key] = n
  }
  return out
}

async function loadPool(): Promise<XmrPoolView | null> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.pool
  const [poolsBody, inboundBody, mimirBody] = await Promise.all([
    readJson('/pools'),
    readJson('/inbound_addresses'),
    readJson('/mimir')
  ])
  // A failed read hides XMR. A stale "available" must not outlive a halt we could not see.
  if (poolsBody == null || inboundBody == null) return null
  const pools = asRows(poolsBody).map(row => ({
    asset: typeof row.asset === 'string' ? row.asset : undefined,
    status: typeof row.status === 'string' ? row.status : undefined
  }))
  const inbound = asRows(inboundBody).map(row => ({
    chain: typeof row.chain === 'string' ? row.chain : undefined,
    halted: typeof row.halted === 'boolean' || typeof row.halted === 'string' ? row.halted : undefined
  }))
  const pool = readXmrPool(pools, inbound, asMimir(mimirBody))
  cache = { at: Date.now(), pool }
  return pool
}

/** Flag off returns false without calling THORNode. Flag on still hides a closed or halted pool. */
export async function xmrSwapsLive(): Promise<boolean> {
  if (!readXmrFlag()) return false
  const pool = await loadPool()
  if (!pool) return false
  return xmrSwapsOffered(true, pool)
}
