import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { rateLimit } from '@/lib/rate-limit'
import { getSignalMarket } from '@/lib/signals/market'
import { parseCurrency } from '@/lib/signals/profiles'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function json(body: unknown, cache: string, status = 200) {
  return NextResponse.json(body, { status, headers: { 'cache-control': cache } })
}

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'signals-market', 60)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }
  const currency = parseCurrency(req.nextUrl.searchParams.get('currency') ?? 'usd')
  if (!currency) {
    return apiError(400, 'bad_currency', 'Unsupported currency', 'Use usd, eur, gbp, or btc.')
  }
  const market = await getSignalMarket(currency)
  if (!market.ok) return json(market, 'no-store')
  const cache = market.stale ? 'public, max-age=30' : 'public, max-age=60, stale-while-revalidate=120'
  return json(market, cache)
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
