import { NextRequest } from 'next/server'
import type { SignalAssetId } from '@/lib/signals/asset'
import { loadCardModel, parseCardQuery } from '@/lib/signals/card'
import { renderSignalCard } from '@/lib/signals/card-image'
import { rateLimit } from '@/lib/rate-limit'

const PNG_TTL_MS = 10 * 60 * 1000
const pngCache = new Map<string, { at: number; body: Uint8Array; headers: Headers }>()

function crawler(req: NextRequest): boolean {
  return /Twitterbot|facebookexternalhit/i.test(req.headers.get('user-agent') ?? '')
}

function cacheKey(asset: SignalAssetId, req: NextRequest): string {
  const params = req.nextUrl.searchParams
  return [asset, params.get('preview') ?? '', params.get('currency') ?? '', params.get('timeframe') ?? '', params.get('risk') ?? '', params.get('theme') ?? '', params.get('v') ?? ''].join('|')
}

export async function handleSignalCard(req: NextRequest, asset: SignalAssetId): Promise<Response> {
  const query = parseCardQuery(req.nextUrl.searchParams)
  if (!crawler(req)) {
    const bucket = asset === 'xmr' ? 'signals-card' : `signals-card-${asset}`
    const retryAfter = rateLimit(req, bucket, 80)
    if (retryAfter !== null) {
      return new Response('Too many requests', {
        status: 429,
        headers: { 'retry-after': String(retryAfter), 'cache-control': 'no-store', 'content-type': 'text/plain; charset=utf-8' }
      })
    }
  }
  const key = cacheKey(asset, req)
  const saved = pngCache.get(key)
  if (saved && Date.now() - saved.at < PNG_TTL_MS) {
    return new Response(Buffer.from(saved.body), { headers: saved.headers })
  }
  const model = await loadCardModel(query, asset)
  const cache = query.preview ? 'public, max-age=86400' : 'public, max-age=600, s-maxage=600, stale-while-revalidate=86400'
  const image = await renderSignalCard(model, cache, asset)
  image.headers.set('content-type', 'image/png')
  image.headers.set('Cross-Origin-Resource-Policy', 'cross-origin')
  image.headers.set('x-content-type-options', 'nosniff')
  if (query.preview) image.headers.set('x-robots-tag', 'noindex')
  const body = new Uint8Array(await image.arrayBuffer())
  if (pngCache.size > 24) pngCache.clear()
  pngCache.set(key, { at: Date.now(), body, headers: image.headers })
  return new Response(Buffer.from(body), { headers: image.headers })
}
