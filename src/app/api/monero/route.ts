import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { CDN, NO_STORE_HEADERS, publicCdnHeaders } from '@/lib/cdn-cache'
import { loadMoneroLaunch } from '@/lib/monero-launch'
import { rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

// Read-only launch snapshot. The body is the same for every visitor, so the
// CDN may serve it. A total THORNode miss is not cached.

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'monero-tracker', 60)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }
  const report = await loadMoneroLaunch()
  const headers = report.ok ? publicCdnHeaders(CDN.moneroTracker) : NO_STORE_HEADERS
  return NextResponse.json(report, { headers })
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
