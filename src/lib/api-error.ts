import { NextResponse } from 'next/server'
import { AppConfig } from '@/config'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'

// Structured JSON error body for the public /api/* endpoints. `error` keeps the
// original human-readable string for existing clients; `code` and `hint` give
// agents a stable machine-readable code and a resolution hint.
export function apiError(status: number, code: string, message: string, hint: string, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers)
  if (!responseHeaders.has('cache-control')) responseHeaders.set('Cache-Control', NO_STORE_HEADERS['Cache-Control'])
  // A no-store body must not be saved by the CDN either, including when a caller
  // set Cache-Control and forgot the Vercel-specific header.
  if (!responseHeaders.has('vercel-cdn-cache-control')) {
    const cacheControl = responseHeaders.get('cache-control') ?? ''
    if (cacheControl.includes('no-store')) responseHeaders.set('Vercel-CDN-Cache-Control', NO_STORE_HEADERS['Vercel-CDN-Cache-Control'])
  }
  return NextResponse.json(
    { error: message, code, hint, documentation: `${AppConfig.baseUrl}/developers` },
    { status, headers: responseHeaders }
  )
}

export function methodNotAllowed(allow: string[]) {
  const handler = () =>
    apiError(
      405,
      'method_not_allowed',
      'Method not allowed',
      `This endpoint only supports: ${allow.join(', ')}.`,
      { Allow: allow.join(', ') }
    )
  return handler
}
