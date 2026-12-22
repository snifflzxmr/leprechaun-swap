import { bazaarDb } from '@/lib/bazaar/db'
import { json } from '@/lib/bazaar/http'
import { markPaid } from '@/lib/bazaar/service'
import { isFreshEventTs, verifyWebhook } from '@/lib/bazaar/xmrpay'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const raw = await request.text()
  let payload: { event?: string; order_id?: string; txid?: string; event_ts?: number }
  try {
    payload = JSON.parse(raw) as typeof payload
  } catch {
    return json({ error: 'invalid json' }, 400)
  }
  if (!payload.order_id) return json({ error: 'order_id required' }, 400)

  const order = bazaarDb().prepare('select id, seller_id, listing_id, status from orders where id = ?').get(payload.order_id) as
    | { id: string; seller_id: string; listing_id: string; status: string }
    | undefined
  if (!order) return json({ error: 'unknown order' }, 404)

  const settings = bazaarDb().prepare('select webhook_secret from seller_pay where user_id = ?').get(order.seller_id) as
    | { webhook_secret: string | null }
    | undefined
  const secret = settings?.webhook_secret
  if (!secret) return json({ error: 'webhook secret is not configured' }, 401)

  const header = request.headers.get('x-xmr-pay-signature')
  if (!verifyWebhook(raw, secret, header)) return json({ error: 'bad signature' }, 401)
  if (!isFreshEventTs(payload.event_ts)) return json({ error: 'stale event_ts' }, 401)
  if (payload.event !== 'order.paid') return json({ error: 'unsupported event' }, 400)

  if (order.status === 'pending_payment') {
    const txid = (payload.txid || `webhook${order.id}`).toLowerCase().replace(/[^0-9a-f]/g, '').padEnd(64, '0').slice(0, 64)
    markPaid(order.id, order.listing_id, txid, false)
  }
  return json({ ok: true, order_id: order.id, status: 'payment_verified' })
}
