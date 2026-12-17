import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { CDN, NO_STORE_HEADERS, publicCdnHeaders } from '@/lib/cdn-cache'
import { buildNetworkHealth } from '@/lib/network-health'
import { rateLimit } from '@/lib/rate-limit'
import { isXmrAssetId } from '@/lib/xmr'
import { xmrSwapsLive } from '@/lib/xmr-availability'

export const dynamic = 'force-dynamic'

const TTL_MS = 45_000
const GATEWAY = 'https://gateway.liquify.com/chain/thorchain_api/thorchain'
const MIDGARD = 'https://gateway.liquify.com/chain/thorchain_midgard'

let cached: { at: number; body: ReturnType<typeof buildNetworkHealth> } | null = null

async function readJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/health' },
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000)
    })
    if (!res.ok) return null
    return (await res.json()) as unknown
  } catch {
    return null
  }
}

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'network-health', 60)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, { 'Retry-After': String(retryAfter) })
  }
  if (cached && Date.now() - cached.at < TTL_MS) {
    return NextResponse.json(cached.body, { headers: publicCdnHeaders(CDN.networkHealth) })
  }
  const [inbound, mimir, pools, stats, queue] = await Promise.all([
    readJson(`${GATEWAY}/inbound_addresses`),
    readJson(`${GATEWAY}/mimir`),
    readJson(`${MIDGARD}/v2/pools`),
    readJson(`${MIDGARD}/v2/stats`),
    readJson(`${GATEWAY}/queue`)
  ])
  const runePrice = Number((stats as { runePriceUSD?: string } | null)?.runePriceUSD)
  const queueRow = queue as { swap?: unknown; outbound?: unknown } | null
  const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : Array.isArray(value) ? value.length : 0)
  const body = buildNetworkHealth({
    inbound: Array.isArray(inbound) ? inbound : [],
    mimir: mimir && typeof mimir === 'object' ? (mimir as Record<string, number>) : {},
    pools: Array.isArray(pools) ? pools : [],
    runePriceUsd: Number.isFinite(runePrice) ? runePrice : 0,
    swapQueue: count(queueRow?.swap),
    outboundQueue: count(queueRow?.outbound)
  })
  const offered = await xmrSwapsLive()
  if (!offered) body.pools = body.pools.filter(pool => !isXmrAssetId(pool.asset))
  if (body.chains.length) cached = { at: Date.now(), body }
  const payload = body.chains.length ? body : (cached?.body ?? body)
  // An empty snapshot is an outage, not a document to pin at the edge.
  const headers = payload.chains.length ? publicCdnHeaders(CDN.networkHealth) : NO_STORE_HEADERS
  return NextResponse.json(payload, { headers })
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
