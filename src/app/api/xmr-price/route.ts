import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { CDN, NO_STORE_HEADERS, publicCdnHeaders } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { getXmrQuote } from '@/lib/xmr-price'

export const dynamic = 'force-dynamic'

function json(body: unknown, status = 200, cache = status === 200) {
  return NextResponse.json(body, { status, headers: cache ? publicCdnHeaders(CDN.xmrPrice) : NO_STORE_HEADERS })
}

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'xmr-price', 60)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds (see the Retry-After header).`, {
      'Retry-After': String(retryAfter)
    })
  }

  const quote = await getXmrQuote()
  // A miss is not a price. Leave it uncached so the next poll can try again.
  if (!quote) return json({ usd: null, change24h: null, sparkline: [] }, 200, false)
  return json({ usd: quote.usd, change24h: quote.change24h, sparkline: quote.sparkline })
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
