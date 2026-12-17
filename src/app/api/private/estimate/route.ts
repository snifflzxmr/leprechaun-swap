import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { estimatePrivateSwap, KycRipError } from '@/lib/kyc-rip'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { isSameOrigin } from '@/lib/same-origin'
import { PRIVATE_PROVIDER } from '@/lib/private-provider'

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
  const retryAfter = rateLimit(req, 'private-estimate', 60)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }
  const parsed = await readBody(req)
  if (parsed instanceof Response) return parsed
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return apiError(400, 'invalid_body', 'The quote request was not understood.', 'Send a JSON quote request.')
  }
  const record = parsed as Record<string, unknown>
  try {
    const quote = await estimatePrivateSwap({
      sellAsset: field(record, 'sellAsset', 160),
      buyAsset: field(record, 'buyAsset', 160),
      sellAmount: field(record, 'sellAmount', 40)
    })
    return NextResponse.json(
      {
        routes: [
          {
            sellAsset: field(record, 'sellAsset', 160),
            buyAsset: field(record, 'buyAsset', 160),
            sellAmount: field(record, 'sellAmount', 40),
            expectedBuyAmount: quote.amountTo,
            fees: [],
            providers: [PRIVATE_PROVIDER],
            estimatedTime: quote.etaSeconds ? { total: quote.etaSeconds } : undefined,
            meta: {
              private: {
                engine: quote.engine,
                provider: quote.provider,
                kyc: 'A',
                logPolicy: 'A',
                etaMinutes: quote.etaSeconds ? Math.round(quote.etaSeconds / 60) : undefined
              }
            }
          }
        ]
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    return fromKyc(error)
  }
}

function fromKyc(error: unknown) {
  if (error instanceof KycRipError) {
    const status = error.status === 429 ? 429 : error.status >= 400 && error.status < 500 ? error.status : 502
    return apiError(status, error.code || 'upstream_unreachable', error.message, 'Try a different amount, or try again in a moment.', 
      status === 429 ? { 'Retry-After': String(error.retryAfter ?? 30) } : undefined
    )
  }
  return apiError(502, 'upstream_unreachable', 'The private swap service did not respond.', 'Try again in a moment.')
}

const unsupported = methodNotAllowed(['POST'])
export const GET = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
