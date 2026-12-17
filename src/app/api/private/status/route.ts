import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { KycRipError, lookupPrivateOrder } from '@/lib/kyc-rip'
import { presentPrivateOrder } from '@/lib/kyc-rip-map'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { isSameOrigin } from '@/lib/same-origin'

export const dynamic = 'force-dynamic'

const MAX_BODY = 2_000

function field(record: Record<string, unknown>, key: string, max: number): string {
  const value = record[key]
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return apiError(403, 'forbidden', 'Cross-origin requests are not allowed', 'This endpoint only serves this site.')
  }
  const retryAfter = rateLimit(req, 'private-status', 80)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }
  const text = await req.text()
  if (Buffer.byteLength(text) > MAX_BODY) {
    return apiError(413, 'payload_too_large', 'Request body is too large', 'Status requests are limited to a few kilobytes.')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text) as unknown
  } catch {
    return apiError(400, 'invalid_body', 'The status request was not understood.', 'Send the order id.')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return apiError(400, 'invalid_body', 'The status request was not understood.', 'Send the order id.')
  }
  const record = parsed as Record<string, unknown>
  const id = field(record, 'id', 80)
  if (!id) return apiError(400, 'invalid_body', 'An order id is required.', 'Paste the private order id.')
  try {
    const order = await lookupPrivateOrder(id, field(record, 'engine', 40) || undefined, field(record, 'secret', 200) || undefined)
    if (!order) return apiError(404, 'not_found', 'No private order was found.', 'Check the id and the tracking secret.')
    // depositSeen is only true once kyc.rip reports the deposit (CONFIRMING or later)
    // or a txIn that is actually an inbound transaction. WAITING, unknown words, the
    // expected amount, and the deposit memo stay on the deposit step. hash is omitted
    // until then so a truthy amount or memo cannot be stored as a payment.
    const tracking = presentPrivateOrder(order)
    return NextResponse.json(
      {
        status: tracking.status,
        depositSeen: tracking.depositSeen,
        hash: tracking.depositSeen ? tracking.hash : undefined,
        fromAmount: order.fromAmount || order.depositAmount,
        toAmount: order.toAmount,
        depositAddress: order.depositAddress,
        depositAmount: order.depositAmount,
        depositMemo: order.depositMemo,
        provider: order.provider,
        engine: order.engine,
        kyc: order.kyc,
        logPolicy: order.logPolicy,
        pending: order.pending || undefined
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    if (error instanceof KycRipError && error.status === 429) {
      return apiError(429, 'rate_limited', 'Too many requests', 'Try again in a moment.', {
        'Retry-After': String(error.retryAfter ?? 15)
      })
    }
    return apiError(502, 'upstream_unreachable', 'The private order could not be checked.', 'Try again in a moment.')
  }
}

const unsupported = methodNotAllowed(['POST'])
export const GET = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
