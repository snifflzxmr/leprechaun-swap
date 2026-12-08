import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { rateLimit } from '@/lib/rate-limit'
import { getSignalNews } from '@/lib/signals/news'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'signals-news', 30)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }
  const news = await getSignalNews()
  const cache = !news.ok ? 'no-store' : news.stale ? 'public, max-age=60' : 'public, max-age=300, stale-while-revalidate=600'
  return NextResponse.json(news, { headers: { 'cache-control': cache } })
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
