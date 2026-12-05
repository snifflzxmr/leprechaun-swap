import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { rateLimit } from '@/lib/rate-limit'
import { isSameOrigin } from '@/lib/same-origin'
import { upstreamFetch } from '@/lib/upstream'

// The memoless host does not send Access-Control-Allow-Origin and sets
// Cross-Origin-Resource-Policy: same-origin, so the browser cannot read it.
// This proxy is the only caller. Paths are the three the SDK uses.

const DEFAULT_UPSTREAM = 'https://api.thorchain.org/memoless/api/v1'
const UPSTREAM_TIMEOUT_MS = 20_000
const MAX_BODY_BYTES = 16_000

const GET_PATHS = new Set(['assets'])
const POST_PATHS = new Set(['register', 'preflight'])

function upstreamBase() {
  const raw = (process.env.NEXT_PUBLIC_MEMOLESS_API || DEFAULT_UPSTREAM).trim().replace(/\/$/, '')
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    return url
  } catch {
    return null
  }
}

function targetUrl(path: string[]) {
  if (path.length !== 1 || path[0] === '.' || path[0] === '..' || path[0].includes('/')) return null
  const base = upstreamBase()
  if (!base) return null
  const url = new URL(base)
  url.pathname = `${base.pathname.replace(/\/$/, '')}/${encodeURIComponent(path[0])}`
  url.search = ''
  return url
}

async function forward(req: NextRequest, path: string[]) {
  if (!isSameOrigin(req)) {
    return apiError(403, 'forbidden', 'Cross-origin requests are not allowed', 'This proxy only serves this site.')
  }

  const retryAfter = rateLimit(req, 'memoless', 120)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds (see the Retry-After header).`, {
      'Retry-After': String(retryAfter)
    })
  }

  const allowed = req.method === 'GET' || req.method === 'HEAD' ? GET_PATHS : POST_PATHS
  if (!path.length || !allowed.has(path[0])) {
    return apiError(404, 'not_found', 'Unsupported memoless path', 'This proxy only forwards the asset list, registration, and preflight calls.')
  }

  const target = targetUrl(path)
  if (!target) {
    return apiError(502, 'upstream_unreachable', 'The memoless service is not configured', 'The memoless upstream URL is not a usable https address.')
  }

  let body: string | undefined
  if (req.method === 'POST') {
    if (Number(req.headers.get('content-length')) > MAX_BODY_BYTES) {
      return apiError(413, 'payload_too_large', 'Request body is too large', `Memoless requests are limited to ${MAX_BODY_BYTES} bytes.`)
    }
    body = await req.text()
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
      return apiError(413, 'payload_too_large', 'Request body is too large', `Memoless requests are limited to ${MAX_BODY_BYTES} bytes.`)
    }
  }

  const headers = new Headers()
  if (body) headers.set('content-type', 'application/json')

  const upstream = await upstreamFetch(target, {
    method: req.method,
    headers,
    body,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
  }).catch(() => null)

  if (!upstream) {
    return apiError(502, 'upstream_unreachable', 'The memoless service is unreachable', 'The memoless service did not respond. Retry in a moment.')
  }

  return new NextResponse(req.method === 'HEAD' ? null : await upstream.text(), {
    status: upstream.status,
    headers: {
      'content-type': upstream.headers.get('content-type') ?? 'application/json',
      'cache-control': 'no-store'
    }
  })
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params
  return forward(req, path)
}

export async function HEAD(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params
  return forward(req, path)
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params
  return forward(req, path)
}

export const PUT = methodNotAllowed(['GET', 'HEAD', 'POST'])
export const PATCH = methodNotAllowed(['GET', 'HEAD', 'POST'])
export const DELETE = methodNotAllowed(['GET', 'HEAD', 'POST'])
