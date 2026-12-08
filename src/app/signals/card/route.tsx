import { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { loadCardModel, parseCardQuery } from '@/lib/signals/card'
import { renderSignalCard } from '@/lib/signals/card-image'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const query = parseCardQuery(req.nextUrl.searchParams)
  const retryAfter = rateLimit(req, 'signals-card', 80)
  if (retryAfter !== null) {
    return new Response('Too many requests', {
      status: 429,
      headers: { 'retry-after': String(retryAfter), 'cache-control': 'no-store' }
    })
  }
  const model = await loadCardModel(query)
  const cache = query.preview ? 'public, max-age=86400' : 'public, max-age=120, stale-while-revalidate=600'
  const image = await renderSignalCard(model, cache)
  if (query.preview) image.headers.set('x-robots-tag', 'noindex')
  return image
}
