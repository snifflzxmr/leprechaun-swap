import { NextRequest, NextResponse } from 'next/server'
import { AppConfig } from '@/config'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { withIdempotency } from '@/lib/agent/idempotency'
import { rateLimit } from '@/lib/rate-limit'
import { upstreamFetch } from '@/lib/upstream'

const MAX_BODY_BYTES = 4_096
const MAX_EMAIL_LENGTH = 254

async function handlePost(req: NextRequest) {
  const retryAfter = rateLimit(req, 'newsletter', 5)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds (see the Retry-After header).`, {
      'Retry-After': String(retryAfter)
    })
  }

  const tooLarge = () => apiError(413, 'payload_too_large', 'Request body is too large', `Newsletter requests are limited to ${MAX_BODY_BYTES} bytes.`)
  if (Number(req.headers.get('content-length')) > MAX_BODY_BYTES) return tooLarge()

  const raw = await req.text()
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return tooLarge()

  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    body = null
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return apiError(400, 'invalid_json', 'Invalid JSON body', 'Send a JSON object like {"email": "user@example.com"} with Content-Type: application/json.')
  }

  const { email } = body as { email?: unknown }

  if (!email || typeof email !== 'string' || email.length > MAX_EMAIL_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return apiError(400, 'invalid_email', 'Invalid email', 'Provide a valid email address in the "email" field.')
  }

  const apiKey = process.env.BREVO_API_KEY
  if (!apiKey) {
    return apiError(500, 'server_misconfigured', 'Server misconfiguration', `The subscription provider is not configured. Retry later or contact ${AppConfig.supportEmail}.`)
  }

  const res = await upstreamFetch('https://api.brevo.com/v3/contacts', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email,
      listIds: [7],
      updateEnabled: true
    })
  })

  // The provider's message can echo the email. Do not pass it back.
  if (!res.ok && res.status !== 204) {
    return apiError(
      502,
      'upstream_error',
      'Could not subscribe',
      'The subscription provider rejected the request. Verify the email address and retry later.'
    )
  }

  return NextResponse.json({ success: true }, { headers: { 'cache-control': 'no-store' } })
}

export const POST = withIdempotency('newsletter', handlePost)
export const GET = methodNotAllowed(['POST'])
export const PUT = methodNotAllowed(['POST'])
export const PATCH = methodNotAllowed(['POST'])
export const DELETE = methodNotAllowed(['POST'])
