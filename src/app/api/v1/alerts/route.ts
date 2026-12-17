import { NextRequest, NextResponse } from 'next/server'
import { alertAvailability, parseAlertRequest, sendAlert } from '@/lib/alert-ping'
import { apiError } from '@/lib/api-error'
import { CDN, NO_STORE_HEADERS, publicCdnHeaders } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

// Tells the page which optional pings the operator turned on. The tokens themselves are not included.
export function GET() {
  return NextResponse.json(alertAvailability(), { headers: publicCdnHeaders(CDN.alerts) })
}

// One completion ping. The body is two tickers and a destination the browser kept locally.
// The handler sends the message and returns. It does not store the destination, the tickers, or an id.
export async function POST(req: NextRequest) {
  const wait = rateLimit(req, 'alert', 8)
  if (wait !== null) {
    return apiError(429, 'rate_limited', 'Too many alerts.', 'Wait and try again.', { 'retry-after': String(wait) })
  }

  const available = alertAvailability()
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return apiError(400, 'invalid_body', 'The body is not JSON.', 'Send channel, destination, from, and to.')
  }
  const parsed = parseAlertRequest(body)
  if (!parsed) return apiError(400, 'invalid_alert', 'That alert is not valid.', 'Send a ticker pair and a chat id or a 64-character Nostr key.')
  if (!available[parsed.channel]) return apiError(404, 'alerts_disabled', 'That ping is not configured.', 'The operator has not set the key for this channel.')

  try {
    await sendAlert(parsed.channel, parsed.destination, parsed.from, parsed.to)
  } catch {
    return apiError(502, 'alert_failed', 'The ping was not delivered.', 'Try again later.')
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
}
