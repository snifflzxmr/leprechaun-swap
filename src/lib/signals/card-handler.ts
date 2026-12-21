import { NextRequest } from 'next/server'
import { CDN, NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import type { SignalAssetId } from '@/lib/signals/asset'
import { loadCardModel, parseCardQuery } from '@/lib/signals/card'
import { renderSignalCard } from '@/lib/signals/card-image'

export function resetSignalCardCache(): void {
  // Live cards are not stored in process memory. A cached PNG can outlive the
  // market snapshot the page is showing.
}

function applyNoStore(headers: Headers) {
  for (const [key, value] of Object.entries(NO_STORE_HEADERS)) headers.set(key, value)
}

function crawler(req: NextRequest): boolean {
  return /Twitterbot|facebookexternalhit/i.test(req.headers.get('user-agent') ?? '')
}

export async function handleSignalCard(req: NextRequest, asset: SignalAssetId): Promise<Response> {
  const query = parseCardQuery(req.nextUrl.searchParams)
  if (!crawler(req)) {
    const bucket = asset === 'xmr' ? 'signals-card' : `signals-card-${asset}`
    const retryAfter = rateLimit(req, bucket, 80)
    if (retryAfter !== null) {
      return new Response('Too many requests', {
        status: 429,
        headers: { 'retry-after': String(retryAfter), ...NO_STORE_HEADERS, 'content-type': 'text/plain; charset=utf-8' }
      })
    }
  }
  const model = await loadCardModel(query, asset)
  const image = await renderSignalCard(model, query.preview ? CDN.shareCardPreview : CDN.signalCard, asset)
  image.headers.set('content-type', 'image/png')
  image.headers.set('Cross-Origin-Resource-Policy', 'cross-origin')
  image.headers.set('x-content-type-options', 'nosniff')
  if (query.preview) image.headers.set('x-robots-tag', 'noindex')
  // Live cards follow the current market snapshot. Do not let the CDN or a
  // process cache replay a PNG after the page reading has moved.
  if (!query.preview) applyNoStore(image.headers)
  const body = new Uint8Array(await image.arrayBuffer())
  return new Response(Buffer.from(body), { headers: image.headers })
}
