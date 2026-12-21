import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { parseSignalAsset, signalAsset } from '@/lib/signals/asset'
import { getSignalMarket } from '@/lib/signals/market'
import { parseCurrency } from '@/lib/signals/profiles'

export const runtime = 'nodejs'

function json(body: unknown, headers: Record<string, string>, status = 200) {
  return NextResponse.json(body, { status, headers })
}

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'signals-market', 60)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }
  const requestedAsset = req.nextUrl.searchParams.get('asset')
  const asset = requestedAsset === null || requestedAsset === '' ? 'xmr' : parseSignalAsset(requestedAsset)
  if (!asset) {
    return apiError(400, 'bad_asset', 'Unsupported asset', 'Use a coin the signal engine lists.')
  }
  const currency = parseCurrency(req.nextUrl.searchParams.get('currency') ?? 'usd')
  if (!currency || !signalAsset(asset).currencies.includes(currency)) {
    return apiError(400, 'bad_currency', 'Unsupported currency', signalAsset(asset).currencyError)
  }
  const market = await getSignalMarket(currency, asset)
  // The dashboard and the share card must read the same origin snapshot. A CDN
  // HIT or stale-while-revalidate copy can be minutes behind the card render.
  if (!market.ok) return json(market, NO_STORE_HEADERS)
  return json(market, NO_STORE_HEADERS)
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
