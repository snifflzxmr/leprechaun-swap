import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { partnerById } from '@/lib/hop/partners'
import { rateLimit } from '@/lib/rate-limit'
import { getThorTxStatus } from '@/lib/thorchain-api'

export const dynamic = 'force-dynamic'

function thorLeg(node: unknown): 'waiting' | 'seen' | 'done' | 'refunded' | 'failed' {
  if (!node || typeof node !== 'object') return 'waiting'
  const row = node as { tx?: unknown; stages?: Record<string, { completed?: boolean }>; planned_out_txs?: Array<{ refund?: boolean }>; out_txs?: Array<{ memo?: string }> }
  if (!row.tx) return 'waiting'
  const refundMemo = (row.out_txs ?? []).some(out => typeof out.memo === 'string' && out.memo.startsWith('REFUND'))
  if (refundMemo || (row.planned_out_txs ?? []).some(out => out.refund)) return 'refunded'
  if (row.stages?.outbound_signed?.completed) return 'done'
  return 'seen'
}

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'hop-status', 120)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, { 'Retry-After': String(retryAfter) })
  }
  const tx = req.nextUrl.searchParams.get('tx') || ''
  const partner = req.nextUrl.searchParams.get('partner') || ''
  const id = req.nextUrl.searchParams.get('id') || ''
  if (tx && !/^[0-9a-fA-F]{64}$/.test(tx)) return apiError(400, 'bad_request', 'Bad request', 'tx must be a 64 character hash.')
  if (id && !/^[A-Za-z0-9_-]{4,80}$/.test(id)) return apiError(400, 'bad_request', 'Bad request', 'id is not a partner order id.')

  let thor: 'waiting' | 'seen' | 'done' | 'refunded' | 'failed' = 'waiting'
  if (tx) {
    try {
      thor = thorLeg(await getThorTxStatus(tx))
    } catch {
      thor = 'waiting'
    }
  }
  const adapter = partnerById(partner)
  const second = adapter && id ? await adapter.status(id) : null
  return NextResponse.json({ thor, partner: second }, { headers: { 'cache-control': 'no-store' } })
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
