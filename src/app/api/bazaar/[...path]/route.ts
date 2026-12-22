import { bazaarStore, bazaarStoreKind, newId, nowIso, sqlGet, sqlRun } from '@/lib/bazaar/db'
import { ensureSnifflzMediator } from '@/lib/bazaar/cleanup'
import {
  clearSessionCookie,
  createSession,
  destroySession,
  hashPassword,
  PASSWORD_MAX,
  PASSWORD_MIN,
  publicUser,
  readSessionToken,
  sessionCookie,
  userFromRequest,
  verifyPasswordOrDummy
} from '@/lib/bazaar/auth'
import { assertBrowserWrite, BazaarError, clientKey, json, publicError, rateLimited } from '@/lib/bazaar/http'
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
  myMediatorProfile,
  placeBid,
  saveMediatorProfile,
  saveSellerPay,
  searchListings,
  sellerListings,
  sellerProfile,
  setListingStatus,
  unregisterMediator,
  updateEscrow,
  updateListing,
  verifyOrderPayment
} from '@/lib/bazaar/service'
import { createCategory, listCategories } from '@/lib/bazaar/categories'
import { handleXmrpayWebhook } from '@/lib/bazaar/webhook'
import { probeMoneroNode, signWebhook } from '@/lib/bazaar/xmrpay'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ path: string[] }> }

function parts(path: string[]) {
  return path.join('/')
}

function fail(error: unknown): Response {
  if (error instanceof BazaarError) return json({ error: error.message }, error.status)
  return json({ error: publicError(error) }, 400)
}

async function readBody(request: Request, maxBytes = 32_000): Promise<Record<string, unknown>> {
  const raw = await request.text()
  if (raw.length > maxBytes) throw new BazaarError('payload too large', 413)
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new BazaarError('invalid json', 400)
    return parsed as Record<string, unknown>
  } catch (error) {
    if (error instanceof BazaarError) throw error
    throw new BazaarError('invalid json', 400)
  }
}

export async function GET(request: Request, ctx: Ctx) {
  const path = parts((await ctx.params).path)
  const url = new URL(request.url)
  const user = await userFromRequest(request)

  try {
    if (path === 'me') return json({ user: user ? publicUser(user) : null })
    if (path === 'node') {
      return json({
        node: await probeMoneroNode(),
        storage: bazaarStoreKind()
      })
    }
    if (path === 'listings') {
      return json({
        listings: await searchListings({
          q: url.searchParams.get('q') ?? '',
          category: url.searchParams.get('category') ?? '',
          sort: url.searchParams.get('sort') ?? 'newest',
          pay: url.searchParams.get('pay') ?? '',
          escrow: url.searchParams.get('escrow') ?? '',
          bonded: url.searchParams.get('bonded') ?? '',
          pgp: url.searchParams.get('pgp') ?? ''
        })
      })
    }
    if (path === 'my-listings') {
      if (!user) return json({ error: 'sign in required' }, 401)
      return json({ listings: await sellerListings(user) })
    }
    if (path.startsWith('listings/')) {
      const listing = await getListing(path.slice('listings/'.length), user)
      return listing ? json({ listing }) : json({ error: 'not found' }, 404)
    }
    if (path === 'categories') return json({ categories: await listCategories() })
    if (path === 'mediators') {
      return json({
        mediators: await listMediators(),
        mine: user ? await myMediatorProfile(user) : null,
        signedIn: Boolean(user)
      })
    }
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
      return json({ settings: await getSellerPay(user.id) })
    }
    return json({ error: 'not found' }, 404)
  } catch (error) {
    return fail(error)
  }
}

export async function POST(request: Request, ctx: Ctx) {
  const blocked = assertBrowserWrite(request)
  if (blocked) return blocked
  const path = parts((await ctx.params).path)
  const user = await userFromRequest(request)

  try {
    if (path === 'auth/signup' || path === 'auth/login') {
      if (rateLimited(`auth:${clientKey(request)}`, 20, 60_000)) return json({ error: 'slow down' }, 429)
    }

    if (path === 'auth/signup') {
      const body = await readBody(request)
      const username = String(body.username ?? '').trim().toLowerCase()
      const password = String(body.password ?? '')
      const pgpPublicKey = String(body.pgpPublicKey ?? '').trim()
      const pgpFingerprint = String(body.pgpFingerprint ?? '').trim()
      if (!/^[a-z0-9_]{3,24}$/.test(username)) return json({ error: 'Username must be 3–24 letters, numbers, or underscores.' }, 400)
      if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
        return json({ error: 'Password must be 8 to 128 characters.' }, 400)
      }
      if (pgpPublicKey.length > 8000 || pgpFingerprint.length > 80) return json({ error: 'PGP details are too long.' }, 400)
      const id = newId('usr')
      try {
        await sqlRun(
          `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, bio, created_at)
           values (?, ?, ?, ?, ?, '', ?)`,
          [id, username, hashPassword(password), pgpPublicKey || null, pgpFingerprint || null, nowIso()]
        )
      } catch {
        return json({ error: 'That username is taken.' }, 409)
      }
      if (username === 'snifflz') await ensureSnifflzMediator(await bazaarStore())
      const token = await createSession(id)
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token) })
    }

    if (path === 'auth/login') {
      const body = await readBody(request)
      const username = String(body.username ?? '').trim().toLowerCase()
      const password = String(body.password ?? '')
      if (username.length > 24 || password.length > PASSWORD_MAX) return json({ error: 'Username or password is wrong.' }, 401)
      const row = await sqlGet<{ id: string; password_hash: string }>('select id, password_hash from users where username = ?', [username])
      if (!verifyPasswordOrDummy(password, row?.password_hash) || !row) return json({ error: 'Username or password is wrong.' }, 401)
      const token = await createSession(row.id)
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token) })
    }

    if (path === 'auth/logout') {
      await destroySession(readSessionToken(request))
      return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() })
    }

    if (!user) return json({ error: 'sign in required' }, 401)
    const listingWrite = path === 'listings' || path === 'listings/update' || path.startsWith('listings/')
    const body = await readBody(request, listingWrite ? 2_400_000 : 32_000)

    if (path === 'categories') {
      if (rateLimited(`category:${clientKey(request)}`, 10, 60_000)) return json({ error: 'slow down' }, 429)
      return json(await createCategory(user.id, body.name))
    }
    if (path === 'listings') {
      if (rateLimited(`listing:${clientKey(request)}`, 10, 60_000)) return json({ error: 'slow down' }, 429)
      return json({ id: await createListing(user, body) })
    }
    if (path === 'listings/update') {
      await updateListing(user, String(body.listingId ?? ''), body)
      return json({ ok: true })
    }
    if (path === 'listings/pause' || path === 'listings/resume' || path === 'listings/delete') {
      const status = path.endsWith('pause') ? 'paused' : path.endsWith('resume') ? 'active' : 'removed'
      await setListingStatus(user, String(body.listingId ?? ''), status)
      return json({ ok: true })
    }
    if (path === 'bids') {
      if (rateLimited(`bid:${clientKey(request)}`, 20, 60_000)) return json({ error: 'slow down' }, 429)
      await placeBid(user, String(body.listingId ?? ''), String(body.amountXmr ?? ''))
      return json({ ok: true })
    }
    if (path === 'orders') {
      if (rateLimited(`order:${clientKey(request)}`, 20, 60_000)) return json({ error: 'slow down' }, 429)
      return json({ id: await createOrder(user, body) })
    }
    if (path === 'messages') {
      if (rateLimited(`message:${clientKey(request)}`, 40, 60_000)) return json({ error: 'slow down' }, 429)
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
    if (path === 'mediators') {
      if (rateLimited(`mediator:${clientKey(request)}`, 10, 60_000)) return json({ error: 'slow down' }, 429)
      return json({ mediator: await saveMediatorProfile(user, body) })
    }
    if (path === 'verify') {
      if (rateLimited(`verify:${clientKey(request)}`, 30, 60_000)) return json({ error: 'slow down' }, 429)
      const result = await verifyOrderPayment(user, String(body.orderId ?? ''), String(body.txid ?? ''), String(body.proof ?? ''))
      return json(result)
    }
    if (path === 'seller-pay') {
      if (rateLimited(`seller-pay:${clientKey(request)}`, 20, 60_000)) return json({ error: 'slow down' }, 429)
      return json({ settings: await saveSellerPay(user.id, body) })
    }
    if (path === 'webhook-test') {
      if (rateLimited(`webhook-test:${clientKey(request)}`, 10, 60_000)) return json({ error: 'slow down' }, 429)
      const settings = await getSellerPay(user.id)
      const secret = settings.webhook_secret?.trim() ?? ''
      if (!secret) return json({ error: 'Webhook secret is not configured.' }, 400)
      const orderId = String(body.orderId ?? '')
      if (!/^ord_[a-z0-9]+$/.test(orderId)) return json({ error: 'Order not found.' }, 404)
      const order = await sqlGet<{ id: string; seller_id: string; buyer_id: string; status: string }>(
        'select id, seller_id, buyer_id, status from orders where id = ?',
        [orderId]
      )
      if (!order) return json({ error: 'Order not found.' }, 404)
      if (order.seller_id !== user.id && order.buyer_id !== user.id) {
        return json({ error: 'Only an order participant can test this webhook.' }, 403)
      }
      if (order.seller_id !== user.id) return json({ error: 'Only the seller can send a test webhook.' }, 403)
      const payload = JSON.stringify({
        event: 'order.paid',
        order_id: order.id,
        txid: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        confirmations: 1,
        event_ts: Date.now()
      })
      const signature = signWebhook(payload, secret)
      const result = await handleXmrpayWebhook(payload, signature, { dryRun: true })
      return json({ status: result.status, body: result.body, dryRun: true })
    }
    return json({ error: 'not found' }, 404)
  } catch (error) {
    return fail(error)
  }
}

export async function DELETE(request: Request, ctx: Ctx) {
  const blocked = assertBrowserWrite(request)
  if (blocked) return blocked
  const path = parts((await ctx.params).path)
  const user = await userFromRequest(request)
  try {
    if (!user) return json({ error: 'sign in required' }, 401)
    if (path !== 'mediators') return json({ error: 'not found' }, 404)
    if (rateLimited(`mediator:${clientKey(request)}`, 10, 60_000)) return json({ error: 'slow down' }, 429)
    await unregisterMediator(user)
    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}

export async function PATCH(request: Request, ctx: Ctx) {
  const blocked = assertBrowserWrite(request)
  if (blocked) return blocked
  const path = parts((await ctx.params).path)
  const user = await userFromRequest(request)
  try {
    if (!user) return json({ error: 'sign in required' }, 401)
    if (!path.startsWith('listings/') || path === 'listings/update') return json({ error: 'not found' }, 404)
    const listingId = path.slice('listings/'.length)
    if (listingId.includes('/')) return json({ error: 'not found' }, 404)
    const body = await readBody(request, 2_400_000)
    await updateListing(user, listingId, body)
    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}
