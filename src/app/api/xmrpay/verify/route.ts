import { userFromRequest } from '@/lib/bazaar/auth'
import { assertBrowserWrite, BazaarError, clientKey, json, publicError, rateLimited } from '@/lib/bazaar/http'
import { verifyOrderPayment } from '@/lib/bazaar/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const blocked = assertBrowserWrite(request)
  if (blocked) return blocked
  if (rateLimited(`verify:${clientKey(request)}`, 30, 60_000)) return json({ error: 'slow down' }, 429)
  const user = await userFromRequest(request)
  if (!user) return json({ error: 'sign in required' }, 401)
  const body = (await request.json().catch(() => ({}))) as { order_id?: string; orderId?: string; txid?: string; proof?: string }
  try {
    const result = await verifyOrderPayment(user, String(body.order_id || body.orderId || ''), String(body.txid ?? ''), String(body.proof ?? ''))
    const retryable = result.status === 'node-error' || result.status === 'node-disagreement'
    return json(result, retryable ? 503 : 200)
  } catch (error) {
    if (error instanceof BazaarError) return json({ error: error.message }, error.status)
    return json({ error: publicError(error) }, 400)
  }
}
