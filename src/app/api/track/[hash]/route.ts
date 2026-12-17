import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { stagesFromNode } from '@/lib/track-stages'
import { getThorActionsByTxid, getThorTxStatus } from '@/lib/thorchain-api'

export const dynamic = 'force-dynamic'

const HASH = /^(?:0x)?[0-9a-fA-F]{64}$/

export async function GET(req: NextRequest, context: { params: Promise<{ hash: string }> }) {
  const retryAfter = rateLimit(req, 'track', 120)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, { 'Retry-After': String(retryAfter) })
  }
  const { hash } = await context.params
  const decoded = decodeURIComponent(hash).trim()
  if (!HASH.test(decoded)) return apiError(400, 'bad_request', 'Bad request', 'Paste a 64 character transaction hash.')

  try {
    const [node, actions] = await Promise.all([
      getThorTxStatus(decoded).catch(() => null),
      getThorActionsByTxid(decoded).catch(() => null)
    ])
    const snapshot = stagesFromNode(node)
    const action = Array.isArray(actions?.actions) ? actions.actions[0] : undefined
    return NextResponse.json(
      { ...snapshot, actionStatus: typeof action?.status === 'string' ? action.status : undefined },
      { headers: NO_STORE_HEADERS }
    )
  } catch {
    return NextResponse.json({ found: false, complete: false, refunded: false, stages: [] }, { headers: NO_STORE_HEADERS })
  }
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
