import { sqlGet } from '@/lib/bazaar/db'
import { json } from '@/lib/bazaar/http'
import { logWebhook, markPaid } from '@/lib/bazaar/service'
import { isFreshEventTs, verifyWebhook } from '@/lib/bazaar/xmrpay'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function reject(orderId: string | undefined, event: string | undefined, txid: string | undefined, reason: string, status: number) {
  await logWebhook({ orderId, event, txid, accepted: false, reason }).catch(() => undefined)
  return json({ error: reason }, status)
}

export async function POST(request: Request) {
  const raw = await request.text()
  let payload: { event?: string; order_id?: string; txid?: string; event_ts?: number }
  try {
    payload = JSON.parse(raw) as typeof payload
  } catch {
    return reject(undefined, undefined, undefined, 'invalid json', 400)
  }
  if (!payload.order_id) return reject(undefined, payload.event, payload.txid, 'order_id required', 400)

  const order = await sqlGet<{ id: string; seller_id: string; listing_id: string; status: string }>(
    'select id, seller_id, listing_id, status from orders where id = ?',
    [payload.order_id]
  )
  if (!order) return reject(payload.order_id, payload.event, payload.txid, 'unknown order', 404)

  const settings = await sqlGet<{ webhook_secret: string | null }>('select webhook_secret from seller_pay where user_id = ?', [order.seller_id])
  const secret = settings?.webhook_secret
  if (!secret) return reject(order.id, payload.event, payload.txid, 'webhook secret is not configured', 401)

  const header = request.headers.get('x-xmr-pay-signature')
  if (!verifyWebhook(raw, secret, header)) return reject(order.id, payload.event, payload.txid, 'bad signature', 401)
  if (!isFreshEventTs(payload.event_ts)) return reject(order.id, payload.event, payload.txid, 'stale event_ts', 401)
  if (payload.event !== 'order.paid') return reject(order.id, payload.event, payload.txid, 'unsupported event', 400)

  if (order.status === 'pending_payment') {
    const txid = (payload.txid || `webhook${order.id}`).toLowerCase().replace(/[^0-9a-f]/g, '').padEnd(64, '0').slice(0, 64)
    await markPaid(order.id, order.listing_id, txid, false)
  }
  await logWebhook({ orderId: order.id, event: payload.event, txid: payload.txid, accepted: true, reason: 'accepted' })
  return json({ ok: true, order_id: order.id, status: 'payment_verified' })
}
