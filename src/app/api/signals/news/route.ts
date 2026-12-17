import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { CDN, NO_STORE_HEADERS, publicCdnHeaders } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { parseSignalAsset } from '@/lib/signals/asset'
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
  const requestedAsset = req.nextUrl.searchParams.get('asset')
  const asset = requestedAsset === null || requestedAsset === '' ? 'xmr' : parseSignalAsset(requestedAsset)
  if (!asset) {
    return apiError(400, 'bad_asset', 'Unsupported asset', 'Use a coin the signal engine lists.')
  }
  const news = await getSignalNews(asset)
  const cache = !news.ok ? NO_STORE_HEADERS : publicCdnHeaders(news.stale ? CDN.signalNewsStale : CDN.signalNews)
  return NextResponse.json(news, { headers: cache })
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
