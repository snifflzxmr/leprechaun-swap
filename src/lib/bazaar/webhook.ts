import { sqlGet } from './db'
import { expireStaleOrders, logWebhook, markPaid } from './service'
import { isFreshEventTs, verifyWebhook } from './xmrpay'

export type WebhookHandleResult = {
  status: number
  body: Record<string, unknown>
}

async function reject(
  orderId: string | undefined,
  event: string | undefined,
  txid: string | undefined,
  reason: string,
  status: number
): Promise<WebhookHandleResult> {
  await logWebhook({ orderId, event, txid, accepted: false, reason }).catch(() => undefined)
  return { status, body: { error: reason } }
}

function validWebhookTxid(txid: string | undefined): string | null {
  if (!txid) return null
  const value = txid.trim().toLowerCase()
  return /^[0-9a-f]{64}$/.test(value) ? value : null
}

/** Verify and optionally apply an XMRPay webhook. dryRun never marks an order paid. */
export async function handleXmrpayWebhook(
  raw: string,
  signature: string | null,
  options: { dryRun?: boolean } = {}
): Promise<WebhookHandleResult> {
  let payload: { event?: string; order_id?: string; txid?: string; event_ts?: number }
  try {
    payload = JSON.parse(raw) as typeof payload
  } catch {
    return reject(undefined, undefined, undefined, 'invalid json', 400)
  }
  if (!payload.order_id || payload.order_id.length > 80) {
    return reject(undefined, payload.event, payload.txid, 'order_id required', 400)
  }

  const order = await sqlGet<{ id: string; seller_id: string; listing_id: string; status: string }>(
    'select id, seller_id, listing_id, status from orders where id = ?',
    [payload.order_id]
  )
  if (!order) return reject(payload.order_id, payload.event, payload.txid, 'unknown order', 404)

  const settings = await sqlGet<{ webhook_secret: string | null; mode: string }>(
    'select webhook_secret, mode from seller_pay where user_id = ?',
    [order.seller_id]
  )
  const secret = settings?.webhook_secret?.trim() ?? ''
  if (!secret) return reject(order.id, payload.event, payload.txid, 'webhook secret is not configured', 401)
  if (!verifyWebhook(raw, secret, signature)) return reject(order.id, payload.event, payload.txid, 'bad signature', 401)
  if (!isFreshEventTs(payload.event_ts)) return reject(order.id, payload.event, payload.txid, 'stale event_ts', 401)
  if (payload.event !== 'order.paid') return reject(order.id, payload.event, payload.txid, 'unsupported event', 400)

  const txid = validWebhookTxid(payload.txid)
  if (!txid) return reject(order.id, payload.event, payload.txid, 'txid must be 64 hex characters', 400)

  if (options.dryRun) {
    await logWebhook({ orderId: order.id, event: payload.event, txid, accepted: true, reason: 'dry-run' })
    return { status: 200, body: { ok: true, dryRun: true, order_id: order.id, status: order.status } }
  }

  if (settings?.mode !== 'watch') {
    return reject(order.id, payload.event, txid, 'watch mode is not enabled', 403)
  }

  await expireStaleOrders()
  const latest = await sqlGet<{ status: string }>('select status from orders where id = ?', [order.id])
  if (latest?.status === 'pending_payment') {
    await markPaid(order.id, order.listing_id, txid)
  }
  await logWebhook({ orderId: order.id, event: payload.event, txid, accepted: true, reason: 'accepted' })
  return { status: 200, body: { ok: true, order_id: order.id, status: 'payment_verified' } }
}
