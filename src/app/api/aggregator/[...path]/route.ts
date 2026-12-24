import { NextRequest, NextResponse } from 'next/server'
import { mergeQuoteResponses, splitQuoteBodies, stripSiteAffiliateQuery } from '@/lib/affiliate'
import { apiError } from '@/lib/api-error'
import { aggregatorCacheHeaders, NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { filterListedAssetsJson, queryNamesDeniedAsset, requestNamesDeniedAsset } from '@/lib/denied-assets'
import { normalizeQuoteResponse } from '@/lib/halted-quote'
import { injectMayaAdaToken, repairMayaQuoteBody, sanitizeMayaQuoteBody } from '@/lib/maya-quote'
import { quoteRoutedHop } from '@/lib/routed-quote-server'
import { rateLimit } from '@/lib/rate-limit'
import { isSameOrigin } from '@/lib/same-origin'
import { upstreamFetch } from '@/lib/upstream'

// Browser stand-in for the swap aggregator. The aggregator key stays on the
// server. A widget embed may send its own x-api-key;
// that key is the embedder's and is already in their page, so it is forwarded
// and the site's affiliate fields are not added to it.

const DEFAULT_UPSTREAM = 'https://api.thorchain.org/v1'
const UPSTREAM_TIMEOUT_MS = 20_000

const ALLOWED = new Set(['quote', 'swap', 'track', 'balance', 'providers', 'tokens', 'price', 'gas', 'chainflip', 'near', 'referral'])

// Same ceiling as the Solana proxy. A quote is a few KB; a larger body is not the swap UI.
const MAX_BODY_BYTES = 100_000

function upstreamBase() {
  return (process.env.USWAP_API_URL || DEFAULT_UPSTREAM).replace(/\/$/, '')
}

function callerKey(req: NextRequest) {
  const key = req.headers.get('x-api-key')?.trim()
  if (!key || key === 'undefined' || key.length > 256) return undefined
  return key
}

function siteKey() {
  const key = process.env.USWAP_API_KEY?.trim()
  return key || undefined
}

// Same shape the browser stores. Anything else is dropped rather than forwarded.
const REFERRAL_CODE = /^[a-z0-9][a-z0-9_-]{1,31}$/

function referralCode(req: NextRequest) {
  const code = req.headers.get('x-referral-code')?.trim().toLowerCase()
  if (!code || !REFERRAL_CODE.test(code)) return null
  return code
}

function targetUrl(req: NextRequest, path: string[]) {
  if (!path.length || !ALLOWED.has(path[0])) return null
  if (path.some(segment => !segment || segment === '.' || segment === '..' || segment.includes('/'))) return null

  const url = new URL(`${upstreamBase()}/${path.map(encodeURIComponent).join('/')}`)
  url.search = req.nextUrl.search
  return url
}

async function forward(req: NextRequest, path: string[]) {
  if (!isSameOrigin(req)) {
    return apiError(403, 'forbidden', 'Cross-origin requests are not allowed', 'This proxy only serves this site.')
  }

  const retryAfter = rateLimit(req, 'aggregator', 600)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds (see the Retry-After header).`, {
      'Retry-After': String(retryAfter)
    })
  }

  const target = targetUrl(req, path)
  if (!target) {
    return apiError(404, 'not_found', 'Unsupported aggregator path', 'This proxy only forwards the swap aggregator routes the interface uses.')
  }

  if (isSwapPath(path) && (req.method === 'GET' || req.method === 'HEAD') && queryNamesDeniedAsset(target.searchParams)) {
    return deniedAssetResponse()
  }

  const incoming = callerKey(req)
  const key = incoming || siteKey()
  const usingSiteKey = !incoming && !!key
  stripSiteAffiliateQuery(target, usingSiteKey)
  const referral = referralCode(req)

  let bodies: string[] | undefined
  let quoteRequest: unknown
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const tooLarge = () =>
      apiError(413, 'payload_too_large', 'Request body is too large', `Aggregator requests are limited to ${MAX_BODY_BYTES} bytes.`)

    if (req.method === 'POST' && Number(req.headers.get('content-length')) > MAX_BODY_BYTES) return tooLarge()

    const raw = await req.text()
    if (req.method === 'POST' && Buffer.byteLength(raw) > MAX_BODY_BYTES) return tooLarge()

    if (isSwapPath(path) && requestNamesDeniedAsset(parsedJson(raw))) {
      return deniedAssetResponse()
    }

    if (raw && req.method === 'POST' && path.length === 1 && path[0] === 'quote') {
      try {
        quoteRequest = JSON.parse(raw) as unknown
        bodies = splitQuoteBodies(quoteRequest, usingSiteKey).map(body => JSON.stringify(sanitizeMayaQuoteBody(body)))
      } catch {
        // A site-key quote that is not JSON is refused. Forwarding it raw would
        // skip the affiliate overwrite and let a client name the fee.
        if (usingSiteKey) {
          return apiError(400, 'bad_request', 'Invalid quote body', 'The quote body must be a JSON object.')
        }
        bodies = [raw]
      }
    } else if (raw) {
      bodies = [raw]
    }
  }

  if (bodies && bodies.length > 1) {
    const results = await Promise.all(bodies.map(body => callUpstream(target, req.method, key, referral, body)))
    const reached = results.flatMap(result => (result ? [result] : []))
    if (reached.length === 0) {
      return apiError(502, 'upstream_unreachable', 'The swap service is unreachable', 'The quote service did not respond. Retry in a moment.')
    }
    const merged = mergeQuoteResponses(reached)
    const repaired = await repairMayaQuoteBody(quoteRequest, merged.body)
    const status = repairedHasRoutes(repaired) ? 200 : merged.status
    return NextResponse.json(repaired, { status, headers: NO_STORE_HEADERS })
  }

  const upstream = await callUpstream(target, req.method, key, referral, bodies?.[0])
  if (!upstream) {
    if (path[0] === 'quote' && quoteRequest) {
      const repaired = await repairMayaQuoteBody(quoteRequest, { routes: [], providerErrors: [{ message: 'The quote service did not respond.' }] })
      if (repairedHasRoutes(repaired)) return NextResponse.json(repaired, { status: 200, headers: NO_STORE_HEADERS })
    }
    return apiError(502, 'upstream_unreachable', 'The swap service is unreachable', 'The quote service did not respond. Retry in a moment.')
  }

  if (path[0] === 'quote') {
    const parsed = parsedJson(upstream.text)
    if (parsed !== undefined) {
      const normalized = normalizeQuoteResponse(upstream.status, parsed)
      const repaired = await repairMayaQuoteBody(quoteRequest ?? parsedJson(bodies?.[0] ?? ''), normalized.body)
      if (repairedHasRoutes(repaired)) {
        return NextResponse.json(repaired, { status: 200, headers: NO_STORE_HEADERS })
      }
      const fallback = await protocolQuoteFallback(quoteRequest ?? parsedJson(bodies?.[0] ?? ''))
      if (fallback) return NextResponse.json(fallback, { status: 200, headers: NO_STORE_HEADERS })
      const status = normalized.status
      return NextResponse.json(repaired, { status, headers: NO_STORE_HEADERS })
    }
  }

  const stripped = path[0] === 'tokens' ? (filterListedAssetsJson(upstream.text) ?? upstream.text) : upstream.text
  const text = path[0] === 'tokens' ? (injectMayaAdaToken(stripped, req.nextUrl.searchParams.get('provider')) ?? stripped) : stripped
  return new NextResponse(text, {
    status: upstream.status,
    headers: {
      'content-type': upstream.contentType,
      ...aggregatorCacheHeaders({
        method: req.method,
        path,
        status: upstream.status,
        searchParams: req.nextUrl.searchParams,
        callerKey: !!incoming
      })
    }
  })
}

function repairedHasRoutes(body: unknown): boolean {
  return !!body && typeof body === 'object' && Array.isArray((body as { routes?: unknown }).routes) && ((body as { routes: unknown[] }).routes.length > 0)
}

async function protocolQuoteFallback(request: unknown) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) return undefined
  const record = request as Record<string, unknown>
  const sellAsset = typeof record.sellAsset === 'string' ? record.sellAsset : ''
  const buyAsset = typeof record.buyAsset === 'string' ? record.buyAsset : ''
  const sellAmount = typeof record.sellAmount === 'string' ? record.sellAmount : ''
  if (!sellAsset || !buyAsset || !sellAmount) return undefined
  try {
    const quote = await quoteRoutedHop({
      sellAsset,
      buyAsset,
      sellAmount,
      destinationAddress: typeof record.destinationAddress === 'string' ? record.destinationAddress : undefined,
      refundAddress: typeof record.refundAddress === 'string' ? record.refundAddress : undefined,
      sourceAddress: typeof record.sourceAddress === 'string' ? record.sourceAddress : undefined,
      providers: Array.isArray(record.providers) ? record.providers.filter((item): item is string => typeof item === 'string') : undefined
    })
    return { routes: [quote] }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'This route could not be quoted.'
    return { routes: [], providerErrors: [{ message }] }
  }
}

function parsedJson(raw: string): unknown {
  if (!raw) return undefined
  try {
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}

const SWAP_PATHS = new Set(['quote', 'swap', 'chainflip', 'near'])

function isSwapPath(path: string[]) {
  return path.length > 0 && SWAP_PATHS.has(path[0] ?? '')
}

function deniedAssetResponse() {
  return apiError(400, 'unsupported_asset', 'This pair is not available.', 'Choose a listed asset on each side.')
}

async function callUpstream(target: URL, method: string, key: string | undefined, referral: string | null, body?: string) {
  // Fresh headers only. upstreamFetch also drops IP, user-agent, referer, and cookies
  // if one of those were ever added here by mistake.
  const headers = new Headers()
  if (body) headers.set('content-type', 'application/json')
  if (referral) headers.set('x-referral-code', referral)
  if (key) headers.set('x-api-key', key)

  const upstream = await upstreamFetch(target, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
  }).catch(() => null)

  if (!upstream) return null
  return {
    status: upstream.status,
    contentType: upstream.headers.get('content-type') ?? 'application/json',
    text: await upstream.text()
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params
  return forward(req, path)
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params
  return forward(req, path)
}

export async function HEAD(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params
  return forward(req, path)
}
