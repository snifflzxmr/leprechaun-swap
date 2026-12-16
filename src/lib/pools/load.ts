import { buildNetworkHealth, type HealthChain } from '@/lib/network-health'
import { mapPoolStats, poolStatsNote, type PoolRow } from '@/lib/pools/stats'

// Public Midgard and THORNode only. No API key. Midgard's full pool list is
// large, so a miss falls back to THORNode instead of failing the page.

const MIDGARD = 'https://gateway.liquify.com/chain/thorchain_midgard'
const THOR = 'https://gateway.liquify.com/chain/thorchain_api/thorchain'
const FRESH_MS = 60_000
const PARTIAL_MS = 15_000
const STALE_MS = 10 * 60_000

export type PoolBoard = {
  rows: PoolRow[]
  runePriceUsd: number | null
  chains: HealthChain[]
  pausesKnown: boolean
  midgard: boolean
  thornode: boolean
  fetchedAt: number | null
  error: string | null
  note: string
}

let memory: { at: number; board: PoolBoard } | null = null
let inflight: Promise<PoolBoard> | null = null

async function readJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/pools' },
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(12000)
    })
    if (!res.ok || (res.status >= 300 && res.status < 400)) return null
    return (await res.json()) as unknown
  } catch {
    return null
  }
}

function runePrice(stats: unknown): number {
  if (!stats || typeof stats !== 'object') return 0
  const value = Number((stats as { runePriceUSD?: unknown }).runePriceUSD)
  return Number.isFinite(value) && value > 0 ? value : 0
}

async function pull(): Promise<PoolBoard> {
  const [midgardPools, stats, thorPools, inbound, mimir] = await Promise.all([
    readJson(`${MIDGARD}/v2/pools?period=24h`),
    readJson(`${MIDGARD}/v2/stats`),
    readJson(`${THOR}/pools`),
    readJson(`${THOR}/inbound_addresses`),
    readJson(`${THOR}/mimir`)
  ])
  const price = runePrice(stats)
  const midgard = Array.isArray(midgardPools) && midgardPools.length > 0
  const thornode = Array.isArray(thorPools) && thorPools.length > 0
  const rows = mapPoolStats({
    midgardPools: midgard ? midgardPools : undefined,
    thorPools: thornode ? thorPools : undefined,
    runePriceUsd: price
  })
  const health = buildNetworkHealth({
    inbound: Array.isArray(inbound) ? inbound : [],
    mimir: mimir && typeof mimir === 'object' ? (mimir as Record<string, number>) : {},
    pools: [],
    runePriceUsd: price,
    swapQueue: 0,
    outboundQueue: 0
  })
  const board: PoolBoard = {
    rows,
    runePriceUsd: price > 0 ? price : null,
    chains: health.chains,
    pausesKnown: Array.isArray(inbound),
    midgard,
    thornode,
    fetchedAt: rows.length ? Date.now() : null,
    error: rows.length ? null : 'Pool data was not available.',
    note: poolStatsNote({ midgard, thornode, rows })
  }
  if (rows.length) memory = { at: Date.now(), board }
  return board
}

/** One shared read of the public pool documents, reused for a minute. */
export function loadPoolBoard(): Promise<PoolBoard> {
  if (memory && Date.now() - memory.at < (memory.board.midgard ? FRESH_MS : PARTIAL_MS)) return Promise.resolve(memory.board)
  if (inflight) return inflight
  inflight = pull()
    .then(board => {
      if (!board.rows.length && memory && Date.now() - memory.at < STALE_MS) return memory.board
      return board
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}
