import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { isSameOrigin } from '@/lib/same-origin'
import { upstreamFetch } from '@/lib/upstream'
import { xmrSwapsLive } from '@/lib/xmr-availability'
import { buildXmrQuoteRequest, parseXmrQuoteBody, routeFromThorQuote, type ThorSwapQuote } from '@/lib/xmr-quote'

export const dynamic = 'force-dynamic'

const MAX_BODY = 4_000

// Quotes an XMR pair on THORNode. Hidden, and refused, unless the server flag
// is on and the pool is Available and not halted. The affiliate pair is the
// same one every other THORChain quote on this site uses.

async function readBody(req: NextRequest): Promise<unknown | Response> {
  if (Number(req.headers.get('content-length')) > MAX_BODY) {
    return apiError(413, 'payload_too_large', 'Request body is too large', 'Quote requests are limited to a few kilobytes.')
  }
  const text = await req.text()
  if (Buffer.byteLength(text) > MAX_BODY) {
    return apiError(413, 'payload_too_large', 'Request body is too large', 'Quote requests are limited to a few kilobytes.')
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    return apiError(400, 'invalid_body', 'The quote request was not understood.', 'Send a JSON quote request.')
  }
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return apiError(403, 'forbidden', 'Cross-origin requests are not allowed', 'This endpoint only serves this site.')
  }
  const retryAfter = rateLimit(req, 'xmr-quote', 30)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }

  const parsed = await readBody(req)
  if (parsed instanceof Response) return parsed
  const request = parseXmrQuoteBody(parsed)
  if ('error' in request) return apiError(400, 'invalid_body', request.error, 'Check the assets, the amount, and the addresses.')

  // Checked after the body parses so a flag-off deploy and a closed pool
  // answer the same way: the pair is not available.
  if (!(await xmrSwapsLive())) {
    return apiError(404, 'not_found', 'This pair is not available.', 'Choose a listed asset on each side.')
  }

  const built = buildXmrQuoteRequest(request)
  if ('error' in built) return apiError(400, 'invalid_body', built.error, 'Check the assets, the amount, and the addresses.')

  const upstream = await upstreamFetch(built.url, { signal: AbortSignal.timeout(20_000) }).catch(() => null)
  if (!upstream) {
    return apiError(502, 'upstream_unreachable', 'The quote service did not respond.', 'Try again in a moment.')
  }
  const data = (await upstream.json().catch(() => null)) as ThorSwapQuote | null
  if (!upstream.ok || !data || typeof data !== 'object') {
    const message = data && typeof data.message === 'string' ? data.message : 'The quote service did not return a route.'
    return apiError(502, 'upstream_unreachable', message.slice(0, 240), 'Try again in a moment.')
  }

  const mapped = routeFromThorQuote(data, request)
  if ('error' in mapped) return apiError(502, 'upstream_unreachable', mapped.error, 'Try a different amount, or try again in a moment.')
  return NextResponse.json({ routes: [mapped.route] }, { headers: NO_STORE_HEADERS })
}

const unsupported = methodNotAllowed(['POST'])
export const GET = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
