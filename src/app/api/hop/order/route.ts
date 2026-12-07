import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { openChainOrder } from '@/lib/hop/find-route'
import { partnerById } from '@/lib/hop/partners'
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

function addressOf(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed.length < 10 || trimmed.length > 256) return null
  if (!/^[A-Za-z0-9:._-]+$/.test(trimmed)) return null
  return trimmed
}

export async function POST(req: NextRequest) {
  const retryAfter = rateLimit(req, 'hop-order', 8)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, { 'Retry-After': String(retryAfter) })
  }
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return apiError(400, 'bad_request', 'Bad request', 'Send JSON.')
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const from = tickerOf(record.from)
  const to = tickerOf(record.to)
  const bridge = tickerOf(record.bridge)
  const partner = typeof record.partner === 'string' ? record.partner : ''
  const amount = amountOf(record.amount)
  const payout = addressOf(record.payoutAddress)
  const refund = record.refundAddress ? addressOf(record.refundAddress) : undefined
  if (!from || !to || !bridge || !partner || amount === null || !payout || (record.refundAddress && !refund)) {
    return apiError(400, 'bad_request', 'Bad request', 'from, to, bridge, partner, amount, and payoutAddress are required.')
  }

  if (bridge === from) {
    const adapter = partnerById(partner)
    if (!adapter) return NextResponse.json({ order: null }, { headers: { 'cache-control': 'no-store' } })
    const created = await adapter.createOrder({ from, to, amount, payout, refund: refund || undefined })
    if (!created) return NextResponse.json({ order: null }, { headers: { 'cache-control': 'no-store' } })
    return NextResponse.json(
      {
        order: {
          depositAddress: created.depositAddress,
          memo: '',
          chain: from,
          asset: from,
          amount: String(amount),
          partnerId: created.id,
          partnerName: adapter.name,
          expectedOut: created.amountOut
        }
      },
      { headers: { 'cache-control': 'no-store' } }
    )
  }

  const opened = await openChainOrder({ from, to, amount, bridge, partner, payout, refund: refund || undefined })
  if (!opened) return NextResponse.json({ order: null }, { headers: { 'cache-control': 'no-store' } })
  return NextResponse.json(
    {
      order: {
        depositAddress: opened.depositAddress,
        memo: opened.memo,
        chain: opened.chain,
        asset: from,
        amount: String(amount),
        partnerId: opened.partnerId,
        partnerName: opened.partnerName,
        expectedOut: opened.expectedOut
      }
    },
    { headers: { 'cache-control': 'no-store' } }
  )
}

const unsupported = methodNotAllowed(['POST'])
export const GET = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
