import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { findHopRoute } from '@/lib/hop/find-route'
import { rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

function amountOf(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1e12) return null
  return parsed
}

function tickerOf(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[A-Za-z0-9]{2,10}$/.test(value)) return null
  return value.toUpperCase()
}

export async function POST(req: NextRequest) {
  const retryAfter = rateLimit(req, 'hop-quote', 40)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, { 'Retry-After': String(retryAfter) })
  }
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return apiError(400, 'bad_request', 'Bad request', 'Send JSON with from, to, and amount.')
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const from = tickerOf(record.from)
  const to = tickerOf(record.to)
  const amount = amountOf(record.amount)
  if (!from || !to || amount === null || from === to) {
    return apiError(400, 'bad_request', 'Bad request', 'from, to, and amount are required.')
  }
  const route = await findHopRoute(from, to, amount)
  return NextResponse.json({ route }, { headers: { 'cache-control': 'no-store' } })
}

const unsupported = methodNotAllowed(['POST'])
export const GET = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
