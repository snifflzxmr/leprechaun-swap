import { diagnoseRescue } from '@/lib/rescue/diagnose'
import { explainRescue, refusedRescueView } from '@/lib/rescue/explain'
import { parseRescueInput } from '@/lib/rescue/input'
import type { RescueBundle, RescueHint, RescueView } from '@/lib/rescue/types'

// Reference data is cached in memory for a short window. A visitor's hash is
// not part of that cache and is not written to a log.

const GATEWAY = 'https://gateway.liquify.com/chain/thorchain_api/thorchain'
const MIDGARD = 'https://gateway.liquify.com/chain/thorchain_midgard'
const TTL_MS = 45_000

type RefData = {
  at: number
  inbound: unknown
  vaults: unknown
  mimir: unknown
  pools: unknown
  outboundQueue: unknown
  scheduledQueue: unknown
  streaming: unknown
  queue: unknown
  height?: number
  blockTimeMs?: unknown
}

let refCache: RefData | null = null

async function readJson(url: string): Promise<{ ok: boolean; body: unknown }> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/rescue' },
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000)
    })
    if (!res.ok) return { ok: false, body: null }
    return { ok: true, body: (await res.json()) as unknown }
  } catch {
    return { ok: false, body: null }
  }
}

function blockTimeOf(body: unknown): unknown {
  if (!body || typeof body !== 'object') return undefined
  return (body as { block_time_ms?: unknown }).block_time_ms
}

function heightOf(body: unknown): number | undefined {
  const rows = Array.isArray(body) ? body : body ? [body] : []
  for (const value of rows) {
    if (!value || typeof value !== 'object') continue
    const height = (value as { thorchain?: unknown }).thorchain
    const n = typeof height === 'number' ? height : typeof height === 'string' ? Number(height) : NaN
    if (Number.isFinite(n) && n > 0) return n
  }
  return undefined
}

async function loadRef(): Promise<RefData> {
  if (refCache && Date.now() - refCache.at < TTL_MS) return refCache
  const [inbound, vaults, mimir, pools, outboundQueue, scheduledQueue, streaming, queue, lastblock, network] = await Promise.all([
    readJson(`${GATEWAY}/inbound_addresses`),
    readJson(`${GATEWAY}/vaults/asgard`),
    readJson(`${GATEWAY}/mimir`),
    readJson(`${GATEWAY}/pools`),
    readJson(`${GATEWAY}/queue/outbound`),
    readJson(`${GATEWAY}/queue/scheduled`),
    readJson(`${GATEWAY}/swaps/streaming`),
    readJson(`${GATEWAY}/queue`),
    readJson(`${GATEWAY}/lastblock`),
    readJson(`${GATEWAY}/network`)
  ])
  const next: RefData = {
    at: Date.now(),
    inbound: inbound.ok ? inbound.body : (refCache?.inbound ?? null),
    vaults: vaults.ok ? vaults.body : (refCache?.vaults ?? null),
    mimir: mimir.ok ? mimir.body : (refCache?.mimir ?? null),
    pools: pools.ok ? pools.body : (refCache?.pools ?? null),
    outboundQueue: outboundQueue.ok ? outboundQueue.body : (refCache?.outboundQueue ?? null),
    scheduledQueue: scheduledQueue.ok ? scheduledQueue.body : (refCache?.scheduledQueue ?? null),
    streaming: streaming.ok ? streaming.body : (refCache?.streaming ?? null),
    queue: queue.ok ? queue.body : (refCache?.queue ?? null),
    height: heightOf(lastblock.body) ?? refCache?.height,
    // A failed network read keeps the previous interval. A 200 that omits
    // block_time_ms is an older node, and diagnosis falls back from there.
    blockTimeMs: network.ok ? blockTimeOf(network.body) : refCache?.blockTimeMs
  }
  if (inbound.ok || refCache) refCache = next
  return next
}

function streamFor(list: unknown, hash: string): unknown {
  if (!Array.isArray(list)) return list
  const want = hash.toLowerCase()
  return list.find(item => {
    if (!item || typeof item !== 'object') return false
    const id = (item as { tx_id?: unknown }).tx_id
    return typeof id === 'string' && id.toLowerCase() === want
  })
}

export async function bundleForHint(hint: RescueHint): Promise<RescueBundle> {
  const ref = await loadRef()
  let txStatus: unknown
  let actions: unknown
  let statusUnavailable = false
  let actionsUnavailable = false
  if (hint.hash) {
    const [status, indexed] = await Promise.all([
      readJson(`${GATEWAY}/tx/status/${encodeURIComponent(hint.hash)}`),
      readJson(`${MIDGARD}/v2/actions?txid=${encodeURIComponent(hint.hash)}`)
    ])
    txStatus = status.body
    actions = indexed.body
    statusUnavailable = !status.ok
    actionsUnavailable = !indexed.ok
  }
  return {
    txStatus,
    actions,
    streaming: hint.hash ? streamFor(ref.streaming, hint.hash) : undefined,
    inbound: ref.inbound,
    vaults: ref.vaults,
    mimir: ref.mimir,
    pools: ref.pools,
    outboundQueue: ref.outboundQueue,
    scheduledQueue: ref.scheduledQueue,
    queue: ref.queue,
    height: ref.height,
    blockTimeMs: ref.blockTimeMs,
    hint,
    statusUnavailable,
    actionsUnavailable
  }
}

export async function viewForBody(body: unknown): Promise<{ status: number; view?: RescueView; error?: 'empty' | 'invalid' }> {
  const parsed = parseRescueInput(body)
  if (!parsed.ok) {
    if (parsed.reason === 'secret') return { status: 400, view: refusedRescueView() }
    return { status: 400, error: parsed.reason === 'empty' ? 'empty' : 'invalid' }
  }
  const bundle = await bundleForHint(parsed.hint)
  return { status: 200, view: explainRescue(diagnoseRescue(bundle)) }
}
