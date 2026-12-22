import { clientKey, json, rateLimited } from '@/lib/bazaar/http'
import { handleXmrpayWebhook } from '@/lib/bazaar/webhook'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (rateLimited(`webhook:${clientKey(request)}`, 60, 60_000)) return json({ error: 'slow down' }, 429)
  const raw = await request.text()
  if (raw.length > 8000) return json({ error: 'payload too large' }, 413)
  const result = await handleXmrpayWebhook(raw, request.headers.get('x-xmr-pay-signature'))
  return json(result.body, result.status)
}
