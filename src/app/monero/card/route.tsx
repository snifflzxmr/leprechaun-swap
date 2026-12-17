import { NextRequest } from 'next/server'
import { renderMoneroCard } from '@/lib/monero-card'
import { loadMoneroLaunch, moneroCardModel, parseCardTheme } from '@/lib/monero-launch'
import { CDN, NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PNG_TTL_MS = 60_000
const pngCache = new Map<string, { at: number; body: Uint8Array; headers: Headers }>()

function crawler(req: NextRequest): boolean {
  return /Twitterbot|facebookexternalhit/i.test(req.headers.get('user-agent') ?? '')
}

export async function GET(req: NextRequest) {
  const theme = parseCardTheme(req.nextUrl.searchParams.get('theme'))
  if (!crawler(req)) {
    const retryAfter = rateLimit(req, 'monero-card', 80)
    if (retryAfter !== null) {
      return new Response('Too many requests', {
        status: 429,
        headers: { 'retry-after': String(retryAfter), ...NO_STORE_HEADERS, 'content-type': 'text/plain; charset=utf-8' }
      })
    }
  }
  const report = await loadMoneroLaunch()
  const model = moneroCardModel(report, theme)
  const key = `${theme}|${model.stamp}`
  const saved = pngCache.get(key)
  if (saved && Date.now() - saved.at < PNG_TTL_MS) {
    return new Response(Buffer.from(saved.body), { headers: saved.headers })
  }
  const image = await renderMoneroCard(model, CDN.moneroCard)
  image.headers.set('content-type', 'image/png')
  image.headers.set('Cross-Origin-Resource-Policy', 'cross-origin')
  image.headers.set('x-content-type-options', 'nosniff')
  const body = new Uint8Array(await image.arrayBuffer())
  if (pngCache.size > 24) pngCache.clear()
  pngCache.set(key, { at: Date.now(), body, headers: image.headers })
  return new Response(Buffer.from(body), { headers: image.headers })
}
