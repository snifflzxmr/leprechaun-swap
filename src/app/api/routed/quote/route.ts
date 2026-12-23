import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { isDeniedAssetId } from '@/lib/denied-assets'
import { rateLimit } from '@/lib/rate-limit'
import { quoteRoutedHop } from '@/lib/routed-quote-server'
import { isSameOrigin } from '@/lib/same-origin'

export const dynamic = 'force-dynamic'

const MAX_BODY = 4_000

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

function field(record: Record<string, unknown>, key: string, max: number): string {
  const value = record[key]
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return apiError(403, 'forbidden', 'Cross-origin requests are not allowed', 'This endpoint only serves this site.')
  }
  const retryAfter = rateLimit(req, 'routed-quote', 80)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }

  const body = await readBody(req)
  if (body instanceof Response) return body
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return apiError(400, 'invalid_body', 'The quote request was not understood.', 'Send a JSON quote request.')
  }
  const record = body as Record<string, unknown>
  const sellAsset = field(record, 'sellAsset', 120)
  const buyAsset = field(record, 'buyAsset', 120)
  const sellAmount = field(record, 'sellAmount', 40)
  if (!sellAsset || !buyAsset || !sellAmount) {
    return apiError(400, 'invalid_body', 'The quote request was not understood.', 'Name the sell asset, buy asset, and amount.')
  }
  if (isDeniedAssetId(sellAsset) || isDeniedAssetId(buyAsset)) {
    return apiError(400, 'unsupported_asset', 'This pair is not available.', 'Choose a listed asset on each side.')
  }

  try {
    const quote = await quoteRoutedHop({
      sellAsset,
      buyAsset,
      sellAmount,
      destinationAddress: field(record, 'destinationAddress', 256) || undefined,
      refundAddress: field(record, 'refundAddress', 256) || undefined,
      sourceAddress: field(record, 'sourceAddress', 256) || undefined,
      providers: Array.isArray(record.providers) ? record.providers.filter((item): item is string => typeof item === 'string') : undefined
    })
    return NextResponse.json({ quote }, { headers: NO_STORE_HEADERS })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'This route could not be quoted.'
    return NextResponse.json({ error: message }, { status: 400, headers: NO_STORE_HEADERS })
  }
}

export const GET = methodNotAllowed(['POST'])
