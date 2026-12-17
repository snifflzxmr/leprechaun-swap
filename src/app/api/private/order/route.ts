import { NextRequest } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { createPrivateOrder, KycRipError } from '@/lib/kyc-rip'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { isSameOrigin } from '@/lib/same-origin'
import { PRIVATE_PROVIDER } from '@/lib/private-provider'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const MAX_BODY = 4_000

async function readBody(req: NextRequest): Promise<unknown | Response> {
  if (Number(req.headers.get('content-length')) > MAX_BODY) {
    return apiError(413, 'payload_too_large', 'Request body is too large', 'Order requests are limited to a few kilobytes.')
  }
  const text = await req.text()
  if (Buffer.byteLength(text) > MAX_BODY) {
    return apiError(413, 'payload_too_large', 'Request body is too large', 'Order requests are limited to a few kilobytes.')
  }
  try {
    return JSON.parse(text) as unknown
  } catch {
    return apiError(400, 'invalid_body', 'The order request was not understood.', 'Send a JSON order request.')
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
  const retryAfter = rateLimit(req, 'private-order', 20)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }
  const parsed = await readBody(req)
  if (parsed instanceof Response) return parsed
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return apiError(400, 'invalid_body', 'The order request was not understood.', 'Send a JSON order request.')
  }
  const record = parsed as Record<string, unknown>
  const destination = field(record, 'destinationAddress', 320)
  const idempotencyKey = field(record, 'idempotencyKey', 80)
  if (!destination || !idempotencyKey) {
    return apiError(400, 'invalid_body', 'A destination address is required.', 'Enter the address that should receive the swap.')
  }
  try {
    const order = await createPrivateOrder({
      sellAsset: field(record, 'sellAsset', 160),
      buyAsset: field(record, 'buyAsset', 160),
      sellAmount: field(record, 'sellAmount', 40),
      destination,
      destinationMemo: field(record, 'destinationMemo', 128) || undefined,
      refundAddress: field(record, 'refundAddress', 320) || undefined,
      engine: field(record, 'engine', 40) || undefined,
      provider: field(record, 'routeProvider', 80) || undefined,
      idempotencyKey
    })
    // No swap status and no tx hash here. The deposit screen starts at not_started and
    // stays there until a later status poll says the deposit was confirmed.
    const sellAmount = order.depositAmount || field(record, 'sellAmount', 40)
    return NextResponse.json(
      {
        routes: [
          {
            sellAsset: field(record, 'sellAsset', 160),
            buyAsset: field(record, 'buyAsset', 160),
            sellAmount,
            expectedBuyAmount: order.toAmount || sellAmount,
            fees: [],
            providers: [PRIVATE_PROVIDER],
            inboundAddress: order.depositAddress,
            destinationAddress: destination,
            memo: order.depositMemo,
            destinationMemo: field(record, 'destinationMemo', 128) || undefined,
            refundAddress: field(record, 'refundAddress', 320) || undefined,
            sourceAddress: field(record, 'sourceAddress', 200) || undefined,
            estimatedTime: order.etaSeconds ? { total: order.etaSeconds } : undefined,
            expiration: order.expiresAt ? Math.floor(Date.parse(order.expiresAt) / 1000) : undefined,
            pending: order.pending || undefined,
            meta: {
              private: {
                engine: order.engine,
                provider: order.provider,
                kyc: 'A',
                logPolicy: 'A',
                tradeId: order.id,
                secret: order.secret,
                etaMinutes: order.etaSeconds ? Math.round(order.etaSeconds / 60) : undefined
              }
            }
          }
        ]
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    if (error instanceof KycRipError) {
      const status = error.status === 429 ? 429 : error.status >= 400 && error.status < 500 ? error.status : 502
      const hint =
        error.code === 'route_unavailable'
          ? 'Quote the pair again and confirm the new provider.'
          : error.message.toLowerCase().includes('refund')
            ? 'Enter a refund address and try again.'
            : 'Check the address and the amount, or try again in a moment.'
      return apiError(status, error.code || 'upstream_unreachable', error.message, hint, status === 429 ? { 'Retry-After': String(error.retryAfter ?? 30) } : undefined)
    }
    return apiError(502, 'upstream_unreachable', 'The private swap service did not respond.', 'Try again in a moment.')
  }
}

const unsupported = methodNotAllowed(['POST'])
export const GET = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
