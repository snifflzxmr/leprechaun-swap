import { newId, nowIso, sqlGet, sqlRun } from '@/lib/bazaar/db'
import {
  clearSessionCookie,
  createSession,
  destroySession,
  hashPassword,
  publicUser,
  readSessionToken,
  sessionCookie,
  userFromRequest,
  verifyPassword
} from '@/lib/bazaar/auth'
import { assertBrowserWrite, clientKey, json, rateLimited } from '@/lib/bazaar/http'
import {
  addMessage,
  addReview,
  advanceOrder,
  createListing,
  createOrder,
  getListing,
  getOrder,
  getSellerPay,
  listMediators,
  listOrders,
  placeBid,
  saveSellerPay,
  searchListings,
  sellerProfile,
  updateEscrow,
  verifyOrderPayment
} from '@/lib/bazaar/service'
import { probeMoneroNode, sandboxEnabled, signWebhook } from '@/lib/bazaar/xmrpay'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ path: string[] }> }

function parts(path: string[]) {
  return path.join('/')
}

export async function GET(request: Request, ctx: Ctx) {
  const path = parts((await ctx.params).path)
  const url = new URL(request.url)
  const user = await userFromRequest(request)

  if (path === 'me') return json({ user: user ? publicUser(user) : null, sandbox: sandboxEnabled() })
  if (path === 'node') return json({ node: await probeMoneroNode(), sandbox: sandboxEnabled() })
  if (path === 'listings') {
    return json({
      listings: await searchListings({
        q: url.searchParams.get('q') ?? '',
        category: url.searchParams.get('category') ?? '',
        sort: url.searchParams.get('sort') ?? 'newest',
        pay: url.searchParams.get('pay') ?? ''
      }),
      sandbox: sandboxEnabled()
    })
  }
  if (path.startsWith('listings/')) {
    const listing = await getListing(path.slice('listings/'.length))
    return listing ? json({ listing }) : json({ error: 'not found' }, 404)
  }
  if (path === 'mediators') return json({ mediators: await listMediators() })
  if (path.startsWith('sellers/')) {
    const profile = await sellerProfile(decodeURIComponent(path.slice('sellers/'.length)))
    return profile ? json({ profile }) : json({ error: 'not found' }, 404)
  }
  if (path === 'orders') {
    if (!user) return json({ error: 'sign in required' }, 401)
    return json({ orders: await listOrders(user) })
  }
  if (path.startsWith('orders/')) {
    if (!user) return json({ error: 'sign in required' }, 401)
    const order = await getOrder(user, path.slice('orders/'.length))
    return order ? json({ order }) : json({ error: 'not found' }, 404)
  }
  if (path === 'seller-pay') {
    if (!user) return json({ error: 'sign in required' }, 401)
    return json({ settings: await getSellerPay(user.id), sandbox: sandboxEnabled() })
  }
  return json({ error: 'not found' }, 404)
}

export async function POST(request: Request, ctx: Ctx) {
  const blocked = assertBrowserWrite(request)
  if (blocked) return blocked
  const path = parts((await ctx.params).path)
  const user = await userFromRequest(request)

  try {
    if (path === 'auth/signup' || path === 'auth/login' || path === 'auth/demo') {
      if (rateLimited(`auth:${clientKey(request)}`, 20, 60_000)) return json({ error: 'slow down' }, 429)
    }

    if (path === 'auth/signup') {
      const body = (await request.json()) as { username?: string; password?: string; pgpPublicKey?: string; pgpFingerprint?: string }
      const username = String(body.username ?? '').trim().toLowerCase()
      const password = String(body.password ?? '')
      if (!/^[a-z0-9_]{3,24}$/.test(username)) return json({ error: 'Username must be 3–24 letters, numbers, or underscores.' }, 400)
      if (password.length < 8) return json({ error: 'Password must be at least 8 characters.' }, 400)
      const id = newId('usr')
      try {
        await sqlRun(
          `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, bio, created_at)
           values (?, ?, ?, ?, ?, '', ?)`,
          [id, username, hashPassword(password), body.pgpPublicKey?.trim() || null, body.pgpFingerprint?.trim() || null, nowIso()]
        )
      } catch {
        return json({ error: 'That username is taken.' }, 409)
      }
      const token = await createSession(id)
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token) })
    }

    if (path === 'auth/login' || path === 'auth/demo') {
      const body = (await request.json()) as { username?: string; password?: string; role?: string }
      const username =
        path === 'auth/demo'
          ? body.role === 'seller'
            ? 'demo_seller'
            : body.role === 'mediator'
              ? 'demo_mediator'
              : 'demo_buyer'
          : String(body.username ?? '').trim().toLowerCase()
      const password = path === 'auth/demo' ? 'bazaar-demo' : String(body.password ?? '')
      const row = await sqlGet<{ id: string; password_hash: string }>('select id, password_hash from users where username = ?', [username])
      if (!row || !verifyPassword(password, row.password_hash)) return json({ error: 'Username or password is wrong.' }, 401)
      const token = await createSession(row.id)
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token) })
    }

    if (path === 'auth/logout') {
      await destroySession(readSessionToken(request))
      return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() })
    }

    if (!user) return json({ error: 'sign in required' }, 401)
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>

    if (path === 'listings') return json({ id: await createListing(user, body) })
    if (path === 'bids') {
      await placeBid(user, String(body.listingId ?? ''), String(body.amountXmr ?? ''))
      return json({ ok: true })
    }
    if (path === 'orders') return json({ id: await createOrder(user, body) })
    if (path === 'messages') {
      await addMessage(user, String(body.orderId ?? ''), String(body.body ?? ''), Boolean(body.pgp))
      return json({ ok: true })
    }
    if (path === 'orders/fulfill' || path === 'orders/complete' || path === 'orders/dispute') {
      const action = path.endsWith('fulfill') ? 'fulfill' : path.endsWith('complete') ? 'complete' : 'dispute'
      await advanceOrder(user, String(body.orderId ?? ''), action)
      return json({ ok: true })
    }
    if (path === 'reviews') {
      await addReview(user, String(body.orderId ?? ''), Number(body.rating), String(body.body ?? ''))
      return json({ ok: true })
    }
    if (path === 'escrow') {
      await updateEscrow(user, String(body.orderId ?? ''), body)
      return json({ ok: true })
    }
    if (path === 'verify') {
      if (rateLimited(`verify:${clientKey(request)}`, 30, 60_000)) return json({ error: 'slow down' }, 429)
      const result = await verifyOrderPayment(user, String(body.orderId ?? ''), String(body.txid ?? ''), String(body.proof ?? ''))
      return json(result)
    }
    if (path === 'seller-pay') return json({ settings: await saveSellerPay(user.id, body) })
    if (path === 'webhook-test') {
      const settings = await getSellerPay(user.id)
      const orderId = String(body.orderId ?? '')
      const order = await sqlGet<{ id: string; seller_id: string; status: string }>('select id, seller_id, status from orders where id = ?', [orderId])
      if (!order || order.seller_id !== user.id) return json({ error: 'Choose one of your pending orders.' }, 400)
      const payload = JSON.stringify({
        event: 'order.paid',
        order_id: order.id,
        txid: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        confirmations: 1,
        event_ts: Date.now()
      })
      const signature = signWebhook(payload, settings.webhook_secret || '')
      const origin = new URL(request.url).origin
      const response = await fetch(`${origin}/api/xmrpay/webhook`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-xmr-pay-signature': signature },
        body: payload,
        redirect: 'error'
      })
      return json({ status: response.status, body: await response.json(), signature })
    }
    return json({ error: 'not found' }, 404)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'request failed'
    return json({ error: message }, 400)
  }
}
