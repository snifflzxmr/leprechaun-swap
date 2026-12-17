import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { viewForBody } from '@/lib/rescue/lookup'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// POST so the hash stays out of the URL. The handler does not log the body.
export async function POST(req: NextRequest) {
  const retryAfter = rateLimit(req, 'rescue', 40)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, { 'Retry-After': String(retryAfter) })
  }
  let body: unknown
  try {
    const text = await req.text()
    if (text.length > 4000) return apiError(400, 'bad_request', 'Bad request', 'That request is too large.')
    body = text ? JSON.parse(text) : {}
  } catch {
    return apiError(400, 'bad_request', 'Bad request', 'Send a JSON object.')
  }
  try {
    const result = await viewForBody(body)
    if (result.view) {
      return NextResponse.json(result.view, { status: result.status, headers: NO_STORE_HEADERS })
    }
    const hint =
      result.error === 'empty'
        ? 'Paste a transaction hash, or the deposit address and what you sent.'
        : 'Paste a 64 character transaction hash. An explorer link to that transaction is fine.'
    return apiError(400, 'bad_request', 'Bad request', hint)
  } catch {
    return apiError(503, 'unavailable', 'The network did not answer', 'Try again in a moment.')
  }
}

const unsupported = methodNotAllowed(['POST'])
export const GET = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
