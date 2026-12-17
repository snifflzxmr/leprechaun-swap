import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/api-error'
import { BANNER_API_URL, FALLBACK_BANNER, normalizeBanner, type Banner } from '@/lib/banner'
import { CDN, publicCdnHeaders } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { upstreamFetch } from '@/lib/upstream'

// Proxies the affiliate admin's published banner. Serving it from our own origin
// keeps every visitor's poll on this app — the admin sees a couple of requests a
// minute per instance instead of one per reader — and avoids CORS entirely.
const TTL_MS = 30 * 1000

export const dynamic = 'force-dynamic'

// Held here rather than through fetch's `next.revalidate` so the window is the
// same in dev, in a standalone build and behind any cache configuration.
let cached: { at: number; banner: Banner } | null = null

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'banner', 120)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds (see the Retry-After header).`, {
      'Retry-After': String(retryAfter)
    })
  }

  if (cached && Date.now() - cached.at < TTL_MS) return json(cached.banner)

  try {
    const res = await upstreamFetch(BANNER_API_URL, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) throw new Error('banner api unavailable')

    const banner = normalizeBanner(await res.json())
    cached = { at: Date.now(), banner }
    return json(banner)
  } catch {
    // The admin being down must never take the banner — or the header — with it:
    // keep serving the last good answer, or what shipped with the build.
    return json(cached?.banner ?? FALLBACK_BANNER)
  }
}

const json = (banner: Banner) => NextResponse.json(banner, { headers: publicCdnHeaders(CDN.banner) })
