import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { rateLimit } from '@/lib/rate-limit'
import { getXmrQuote } from '@/lib/xmr-price'

export const dynamic = 'force-dynamic'

const CACHE_CONTROL = 'public, max-age=30, stale-while-revalidate=60'

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'cache-control': status === 200 ? CACHE_CONTROL : 'no-store' } })
}

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'xmr-price', 60)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds (see the Retry-After header).`, {
      'Retry-After': String(retryAfter)
    })
  }

  const quote = await getXmrQuote()
  if (!quote) return json({ usd: null, change24h: null, sparkline: [] })
  return json({ usd: quote.usd, change24h: quote.change24h, sparkline: quote.sparkline })
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
