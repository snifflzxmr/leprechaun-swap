import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/api-error'
import { BANNER_API_URL } from '@/lib/banner'
import { CDN, NO_STORE_HEADERS, immutableCdnHeaders, publicCdnHeaders } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { upstreamFetch } from '@/lib/upstream'

// The banner icon uploaded in the affiliate admin, served from our own origin so
// a visitor's browser never reaches another host to draw the header.
export const dynamic = 'force-dynamic'

const ICON_URL = new URL('icon', BANNER_API_URL.endsWith('/') ? BANNER_API_URL : `${BANNER_API_URL}/`).toString()

// Only what the admin can store, so a compromised or misconfigured upstream
// cannot turn this endpoint into a way to serve arbitrary content from our origin.
const ALLOWED = ['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp', 'image/gif']

const VERSION = /^[A-Za-z0-9._-]{1,128}$/

export async function GET(request: NextRequest) {
  const retryAfter = rateLimit(request, 'banner-icon', 120)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds (see the Retry-After header).`, {
      'Retry-After': String(retryAfter)
    })
  }

  const version = request.nextUrl.searchParams.get('v') ?? ''
  if (version && !VERSION.test(version)) return new NextResponse(null, { status: 404, headers: NO_STORE_HEADERS })

  try {
    const res = await upstreamFetch(`${ICON_URL}?v=${encodeURIComponent(version)}`, {
      signal: AbortSignal.timeout(5000)
    })
    if (!res.ok) return new NextResponse(null, { status: 404, headers: NO_STORE_HEADERS })

    const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim()
    if (!ALLOWED.includes(contentType)) return new NextResponse(null, { status: 404, headers: NO_STORE_HEADERS })

    return new NextResponse(await res.arrayBuffer(), {
      headers: {
        'content-type': contentType,
        // The `v` is a hash of the bytes, so this answer never changes.
        ...(version ? immutableCdnHeaders() : publicCdnHeaders(CDN.bannerIcon)),
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        'x-content-type-options': 'nosniff'
      }
    })
  } catch {
    return new NextResponse(null, { status: 404, headers: NO_STORE_HEADERS })
  }
}
