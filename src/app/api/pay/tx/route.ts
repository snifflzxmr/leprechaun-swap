import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { isTxid } from '@/lib/pay/check-tx-key'
import { loadPublicTx } from '@/lib/pay/tx'
import { rateLimit } from '@/lib/rate-limit'
import { isSameOrigin } from '@/lib/same-origin'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const BLOCKED = ['txKey', 'tx_key', 'key', 'address', 'proof', 'view', 'spend', 'seed']

// POST so the transaction id stays out of the URL. The body may name only that
// public id. The transaction key and the address stay in the browser.
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return apiError(403, 'forbidden', 'Cross-origin requests are not allowed', 'This endpoint only serves this site.')
  }
  const retryAfter = rateLimit(req, 'pay-tx', 40)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, { 'Retry-After': String(retryAfter) })
  }

  let body: unknown
  try {
    const text = await req.text()
    if (text.length > 400) return apiError(400, 'bad_request', 'Bad request', 'That request is too large.')
    body = text ? JSON.parse(text) : {}
  } catch {
    return apiError(400, 'bad_request', 'Bad request', 'Send a JSON object.')
  }

  const record = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  if (!record) return apiError(400, 'bad_request', 'Bad request', 'Send a JSON object.')
  for (const field of BLOCKED) {
    if (field in record) return apiError(400, 'bad_request', 'Bad request', 'Send only the transaction id.')
  }
  const txid = typeof record.txid === 'string' ? record.txid.trim().toLowerCase() : ''
  if (!isTxid(txid)) return apiError(400, 'bad_request', 'Bad request', 'Paste a 64 character transaction id.')

  try {
    const tx = await loadPublicTx(txid)
    if (!tx) return apiError(404, 'not_found', 'Transaction not found', 'That transaction is not on the chain yet, or the node did not answer.')
    return NextResponse.json(tx, { headers: NO_STORE_HEADERS })
  } catch {
    return apiError(503, 'unavailable', 'The network did not answer', 'Try again in a moment.')
  }
}

const unsupported = methodNotAllowed(['POST'])
export const GET = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
