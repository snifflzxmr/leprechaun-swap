import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { CDN, publicCdnHeaders } from '@/lib/cdn-cache'
import { loadPoolBoard } from '@/lib/pools/load'
import { poolTotals } from '@/lib/pools/stats'
import { rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'pool-stats', 60)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, { 'Retry-After': String(retryAfter) })
  }
  const board = await loadPoolBoard()
  if (!board.rows.length) {
    return apiError(503, 'upstream_error', 'Pool data was not available', 'Midgard and THORNode did not return pools. Retry later.')
  }
  const totals = poolTotals(board.rows)
  return NextResponse.json(
    {
      runePriceUsd: board.runePriceUsd,
      totalValueLockedUsd: totals.tvlUsd,
      volume24hUsd: totals.volume24hUsd,
      count: totals.count,
      midgard: board.midgard,
      thornode: board.thornode,
      pausesKnown: board.pausesKnown,
      chains: board.chains,
      pools: board.rows.map(row => ({
        asset: row.asset,
        chain: row.chain,
        ticker: row.ticker,
        status: row.status,
        depthUsd: row.depthUsd,
        volume24hUsd: row.volume24hUsd,
        apr: row.apr,
        apy: row.apy,
        earningsUsd: row.earningsUsd,
        saversApr: row.saversApr,
        saversDepthUsd: row.saversDepthUsd,
        synthSupplyUsd: row.synthSupplyUsd,
        synthMintPaused: row.synthMintPaused,
        tradingHalted: row.tradingHalted,
        xmr: row.xmr,
        note: row.xmr ? 'THORChain published this pool. Leprechaun Swap does not swap XMR on THORChain. The Private tab is a separate kyc.rip route.' : null
      })),
      note: board.note
    },
    { headers: publicCdnHeaders(CDN.pools) }
  )
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
