import { bazaarStore, bazaarStoreKind, newId, nowIso, sqlGet, sqlRun } from '@/lib/bazaar/db'
import { ensureSnifflzMediator } from '@/lib/bazaar/cleanup'
import {
  changePassword,
  clearSessionCookie,
  createSession,
  destroyAllSessions,
  destroySession,
  hashPassword,
  PASSWORD_MAX,
  PASSWORD_MIN,
  publicUser,
  readSessionToken,
  saveAvatar,
  sessionCookie,
  userFromRequest,
  verifyPasswordOrDummy
} from '@/lib/bazaar/auth'
import { assertBrowserWrite, BazaarError, clientKey, json, publicError, rateLimited } from '@/lib/bazaar/http'
import {
  addMessage,
  addReview,
  advanceOrder,
  cancelOrder,
  createListing,
  createOrder,
  getListing,
  getOrder,
  getSellerPay,
  listIncomingOrders,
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
  updateBio,
  updateEscrow,
  updateListing,
  verifyOrderPayment
} from '@/lib/bazaar/service'
import { createCategory, listCategories } from '@/lib/bazaar/categories'
import { handleXmrpayWebhook } from '@/lib/bazaar/webhook'
import { probeMoneroNode, signWebhook } from '@/lib/bazaar/xmrpay'
import { getDirectThread, listDirectThreads, sendDirectMessage, unreadDirectCount } from '@/lib/bazaar/dm'
import { deleteChatMessage, listChatMessages, postChatMessage } from '@/lib/bazaar/chat'
import { listingCoverImage } from '@/lib/bazaar/metadata'
import { parseAvatarImage } from '@/lib/bazaar/image'
import { usernameBanned, toggleListingHidden, adminDeleteChatMessage, moderateUser, assertNotBanned } from '@/lib/bazaar/moderation'
import { addBuyerReview } from '@/lib/bazaar/reviews'
import { listNotifications, markNotificationsRead } from '@/lib/bazaar/notifications'
import { createOffer, listOffers, respondToOffer } from '@/lib/bazaar/offers'
import { followSeller, getWatchlist, saveListing, unfollowSeller, unsaveListing } from '@/lib/bazaar/watchlist'
import { parseBannerUpload, saveBanner, updateShopProfile } from '@/lib/bazaar/shop'
import {
  consumePgpChallenge,
  disabledPasswordHash,
  fingerprintTaken,
  isPgpFingerprint,
  issuePgpChallenge,
  normalizeFingerprint,
  parsePublicKey,
  type PgpChallengePurpose
} from '@/lib/bazaar/pgp'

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
          pgp: url.searchParams.get('pgp') ?? '',
          region: url.searchParams.get('region') ?? '',
          minXmr: url.searchParams.get('minXmr') ?? '',
          maxXmr: url.searchParams.get('maxXmr') ?? '',
          paymentMode: url.searchParams.get('paymentMode') ?? ''
        })
      })
    }
    if (path === 'my-listings') {
      if (!user) return json({ error: 'sign in required' }, 401)
      return json({ listings: await sellerListings(user) })
    }
    if (path.startsWith('listings/') && path.endsWith('/cover')) {
      const listingId = path.slice('listings/'.length, -'/cover'.length)
      if (!listingId || listingId.includes('/')) return json({ error: 'not found' }, 404)
      const cover = await listingCoverImage(listingId)
      if (!cover) return json({ error: 'not found' }, 404)
      return new Response(new Uint8Array(cover.bytes), {
        status: 200,
        headers: {
          'content-type': cover.type,
          'cache-control': 'public, max-age=300',
          'cross-origin-resource-policy': 'cross-origin'
        }
      })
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
      const profile = await sellerProfile(decodeURIComponent(path.slice('sellers/'.length)), user)
      return profile ? json({ profile }) : json({ error: 'not found' }, 404)
    }
    if (path === 'orders') {
      if (!user) return json({ error: 'sign in required' }, 401)
      if (url.searchParams.get('role') === 'seller') return json({ orders: await listIncomingOrders(user) })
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
    if (path === 'dm' || path.startsWith('dm/')) {
      if (!user) return json({ error: 'sign in required' }, 401)
      if (path === 'dm') return json({ threads: await listDirectThreads(user) })
      if (path === 'dm/unread') return json({ unread: await unreadDirectCount(user) })
      const username = decodeURIComponent(path.slice('dm/'.length))
      if (!username || username.includes('/')) return json({ error: 'not found' }, 404)
      return json(await getDirectThread(user, username))
    }
    if (path === 'chat') {
      if (!user) return json({ error: 'sign in required' }, 401)
      return json({
        messages: await listChatMessages(user, {
          after: url.searchParams.get('after'),
          limit: url.searchParams.get('limit')
        })
      })
    }
    if (path === 'notifications') {
      if (!user) return json({ error: 'sign in required' }, 401)
      return json(await listNotifications(user))
    }
    if (path === 'offers') {
      if (!user) return json({ error: 'sign in required' }, 401)
      return json(await listOffers(user))
    }
    if (path === 'watchlist') {
      if (!user) return json({ error: 'sign in required' }, 401)
      return json(await getWatchlist(user))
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
    if (path === 'auth/signup' || path === 'auth/login' || path.startsWith('auth/pgp/')) {
      if (rateLimited(`auth:${clientKey(request)}`, 20, 60_000)) return json({ error: 'slow down' }, 429)
    }

    if (path === 'auth/signup') {
      const body = await readBody(request)
      const username = String(body.username ?? '').trim().toLowerCase()
      const password = String(body.password ?? '')
      if (!/^[a-z0-9_]{3,24}$/.test(username)) return json({ error: 'Username must be 3–24 letters, numbers, or underscores.' }, 400)
      if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
        return json({ error: 'Password must be 8 to 128 characters.' }, 400)
      }
      const id = newId('usr')
      try {
        await sqlRun(
          `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, bio, created_at)
           values (?, ?, ?, ?, ?, '', ?)`,
          [id, username, hashPassword(password), null, null, nowIso()]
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
      if (username.length > 24 || password.length > PASSWORD_MAX) return json({ error: 'Invalid username or password' }, 401)
      const row = await sqlGet<{ id: string; password_hash: string }>('select id, password_hash from users where username = ?', [username])
      if (!verifyPasswordOrDummy(password, row?.password_hash) || !row) return json({ error: 'Invalid username or password' }, 401)
      if (await usernameBanned(username)) return json({ error: 'This account is banned.' }, 403)
      const token = await createSession(row.id)
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token) })
    }

    if (path === 'auth/pgp/start') {
      if (rateLimited(`pgp:${clientKey(request)}`, 10, 60_000)) return json({ error: 'slow down' }, 429)
      const body = await readBody(request)
      const purpose = String(body.purpose ?? '') as PgpChallengePurpose
      if (purpose !== 'register' && purpose !== 'login' && purpose !== 'link') {
        return json({ error: 'Unknown PGP challenge purpose.' }, 400)
      }
      if (purpose === 'link' && !user) return json({ error: 'sign in required' }, 401)

      if (purpose === 'register') {
        const username = String(body.username ?? '').trim().toLowerCase()
        const password = String(body.password ?? '')
        if (!/^[a-z0-9_]{3,24}$/.test(username)) return json({ error: 'Username must be 3–24 letters, numbers, or underscores.' }, 400)
        if (password && (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX)) {
          return json({ error: 'Password must be 8 to 128 characters.' }, 400)
        }
        const taken = await sqlGet<{ id: string }>('select id from users where username = ?', [username])
        if (taken) return json({ error: 'That username is taken.' }, 409)
        const parsed = await parsePublicKey(String(body.pgpPublicKey ?? ''))
        if (await fingerprintTaken(parsed.fingerprint)) return json({ error: 'That PGP fingerprint is already registered.' }, 409)
        const issued = await issuePgpChallenge({
          purpose,
          publicKey: parsed.armored,
          username,
          passwordHash: password ? hashPassword(password) : disabledPasswordHash()
        })
        return json(issued)
      }

      if (purpose === 'login') {
        const identity = String(body.username ?? body.fingerprint ?? '').trim()
        const fingerprint = isPgpFingerprint(identity) ? normalizeFingerprint(identity) : ''
        const username = fingerprint ? '' : identity.toLowerCase()
        const row = fingerprint
          ? await sqlGet<{ id: string; username: string; pgp_public_key: string | null }>(
              'select id, username, pgp_public_key from users where pgp_fingerprint = ?',
              [fingerprint]
            )
          : await sqlGet<{ id: string; username: string; pgp_public_key: string | null }>(
              'select id, username, pgp_public_key from users where username = ?',
              [username]
            )
        if (!row?.pgp_public_key) return json({ error: 'PGP login is not available for that account.' }, 400)
        const issued = await issuePgpChallenge({
          purpose,
          publicKey: row.pgp_public_key,
          username: row.username,
          userId: row.id
        })
        return json(issued)
      }

      if (!user) return json({ error: 'sign in required' }, 401)
      const parsed = await parsePublicKey(String(body.pgpPublicKey ?? ''))
      if (await fingerprintTaken(parsed.fingerprint, user.id)) {
        return json({ error: 'That PGP fingerprint is already registered.' }, 409)
      }
      const issued = await issuePgpChallenge({
        purpose: 'link',
        publicKey: parsed.armored,
        username: user.username,
        userId: user.id
      })
      return json(issued)
    }

    if (path === 'auth/pgp/finish') {
      if (rateLimited(`pgp-finish:${clientKey(request)}`, 20, 60_000)) return json({ error: 'slow down' }, 429)
      const body = await readBody(request)
      const purpose = String(body.purpose ?? '') as PgpChallengePurpose
      if (purpose !== 'register' && purpose !== 'login' && purpose !== 'link') {
        return json({ error: 'Unknown PGP challenge purpose.' }, 400)
      }
      if (purpose === 'link' && !user) return json({ error: 'sign in required' }, 401)
      const proof = String(body.proof ?? body.signedChallenge ?? body.code ?? '')
      const signed = proof.includes('BEGIN PGP SIGNED MESSAGE')
      const challenge = await consumePgpChallenge({
        challengeId: String(body.challengeId ?? ''),
        purpose,
        code: signed ? '' : proof,
        signedChallenge: signed ? proof : String(body.signedChallenge ?? ''),
        userId: purpose === 'link' ? user?.id : null
      })

      if (purpose === 'register') {
        const username = String(challenge.username ?? '').trim().toLowerCase()
        if (!/^[a-z0-9_]{3,24}$/.test(username) || !challenge.password_hash) {
          return json({ error: 'That PGP challenge is invalid.' }, 400)
        }
        if (await fingerprintTaken(challenge.fingerprint)) return json({ error: 'That PGP fingerprint is already registered.' }, 409)
        const id = newId('usr')
        try {
          await sqlRun(
            `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, bio, created_at)
             values (?, ?, ?, ?, ?, '', ?)`,
            [id, username, challenge.password_hash, challenge.public_key, challenge.fingerprint, nowIso()]
          )
        } catch {
          return json({ error: 'That username is taken.' }, 409)
        }
        if (username === 'snifflz') await ensureSnifflzMediator(await bazaarStore())
        const token = await createSession(id)
        return json({ ok: true, fingerprint: challenge.fingerprint }, 200, { 'set-cookie': sessionCookie(token) })
      }

      if (purpose === 'login') {
        if (!challenge.user_id) return json({ error: 'That PGP challenge is invalid.' }, 400)
        const loginUser = await sqlGet<{ username: string }>('select username from users where id = ?', [challenge.user_id])
        if (loginUser && (await usernameBanned(loginUser.username))) return json({ error: 'This account is banned.' }, 403)
        const token = await createSession(challenge.user_id)
        return json({ ok: true }, 200, { 'set-cookie': sessionCookie(token) })
      }

      if (!user) return json({ error: 'sign in required' }, 401)
      if (await fingerprintTaken(challenge.fingerprint, user.id)) {
        return json({ error: 'That PGP fingerprint is already registered.' }, 409)
      }
      await sqlRun('update users set pgp_public_key = ?, pgp_fingerprint = ? where id = ?', [
        challenge.public_key,
        challenge.fingerprint,
        user.id
      ])
      return json({ ok: true, fingerprint: challenge.fingerprint, pgpPublicKey: challenge.public_key })
    }

    if (path === 'auth/logout') {
      await destroySession(readSessionToken(request))
      return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() })
    }

    if (path === 'auth/logout-all') {
      if (!user) return json({ error: 'sign in required' }, 401)
      await destroyAllSessions(user.id)
      return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie() })
    }

    if (!user) return json({ error: 'sign in required' }, 401)
    const listingWrite = path === 'listings' || path === 'listings/update' || path.startsWith('listings/')
    const dmWrite = path === 'dm'
    const avatarWrite = path === 'account/avatar' || path === 'account/banner'
    const proofWrite = path === 'account/profile'
    const body = await readBody(request, listingWrite ? 2_400_000 : avatarWrite ? 800_000 : proofWrite ? 16_000 : dmWrite ? 40_000 : 32_000)
    await assertNotBanned(user, 'perform this action')

    if (path === 'dm') {
      if (rateLimited(`dm:${clientKey(request)}`, 30, 60_000)) return json({ error: 'slow down' }, 429)
      return json(
        await sendDirectMessage(user, {
          to: String(body.to ?? ''),
          ciphertext: String(body.ciphertext ?? ''),
          listingId: body.listingId == null ? null : String(body.listingId)
        })
      )
    }

    if (path === 'chat') {
      if (rateLimited(`chat:${user.id}`, 20, 60_000)) return json({ error: 'slow down' }, 429)
      return json({ message: await postChatMessage(user, body.body) })
    }
    if (path === 'chat/delete') {
      if (rateLimited(`chat-delete:${user.id}`, 30, 60_000)) return json({ error: 'slow down' }, 429)
      await deleteChatMessage(user, body.id)
      return json({ ok: true })
    }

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
    if (path === 'listings/pause' || path === 'listings/resume' || path === 'listings/delete' || path === 'listings/sold') {
      const status = path.endsWith('pause') ? 'paused' : path.endsWith('resume') ? 'active' : path.endsWith('sold') ? 'sold' : 'removed'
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
      await advanceOrder(user, String(body.orderId ?? ''), action, { shippingNote: String(body.shippingNote ?? '') })
      return json({ ok: true })
    }
    if (path === 'orders/cancel') {
      await cancelOrder(user, String(body.orderId ?? ''))
      return json({ ok: true })
    }
    if (path === 'account/bio') {
      return json({ bio: await updateBio(user, String(body.bio ?? '')) })
    }
    if (path === 'account/avatar') {
      if (rateLimited(`avatar:${user.id}`, 10, 60_000)) return json({ error: 'slow down' }, 429)
      const raw = body.avatarUrl === undefined ? body.avatar : body.avatarUrl
      const avatarUrl = raw == null || raw === '' ? null : parseAvatarImage(raw)
      await saveAvatar(user.id, avatarUrl)
      return json({ avatarUrl })
    }
    if (path === 'account/password') {
      if (rateLimited(`password:${clientKey(request)}`, 10, 60_000)) return json({ error: 'slow down' }, 429)
      await changePassword(user.id, String(body.currentPassword ?? ''), String(body.newPassword ?? ''))
      return json({ ok: true })
    }
    if (path === 'reviews') {
      await addReview(user, String(body.orderId ?? ''), Number(body.rating), String(body.body ?? body.comment ?? ''))
      return json({ ok: true })
    }
    if (path.startsWith('orders/') && path.endsWith('/review')) {
      const orderId = path.slice('orders/'.length, -'/review'.length)
      if (!orderId || orderId.includes('/')) return json({ error: 'not found' }, 404)
      return json(await addBuyerReview(user, orderId, Number(body.rating), String(body.comment ?? body.body ?? '')))
    }
    if (path.startsWith('listings/') && path.endsWith('/offers')) {
      const listingId = path.slice('listings/'.length, -'/offers'.length)
      if (!listingId || listingId.includes('/')) return json({ error: 'not found' }, 404)
      if (rateLimited(`offer:${clientKey(request)}`, 20, 60_000)) return json({ error: 'slow down' }, 429)
      return json({ offer: await createOffer(user, listingId, body) })
    }
    if (path.startsWith('offers/') && path.endsWith('/respond')) {
      const offerId = path.slice('offers/'.length, -'/respond'.length)
      if (!offerId || offerId.includes('/')) return json({ error: 'not found' }, 404)
      return json({ offer: await respondToOffer(user, offerId, body.action) })
    }
    if (path === 'notifications/read') {
      return json(await markNotificationsRead(user, body))
    }
    if (path.startsWith('watchlist/')) {
      const listingId = path.slice('watchlist/'.length)
      if (!listingId || listingId.includes('/')) return json({ error: 'not found' }, 404)
      return json(await saveListing(user, listingId))
    }
    if (path.startsWith('sellers/') && path.endsWith('/follow')) {
      const username = decodeURIComponent(path.slice('sellers/'.length, -'/follow'.length))
      if (!username || username.includes('/')) return json({ error: 'not found' }, 404)
      return json(await followSeller(user, username))
    }
    if (path.startsWith('admin/listings/') && path.endsWith('/hide')) {
      const listingId = path.slice('admin/listings/'.length, -'/hide'.length)
      if (!listingId || listingId.includes('/')) return json({ error: 'not found' }, 404)
      return json(await toggleListingHidden(user, listingId))
    }
    if (path.startsWith('admin/users/') && path.endsWith('/moderate')) {
      const username = decodeURIComponent(path.slice('admin/users/'.length, -'/moderate'.length))
      if (!username || username.includes('/')) return json({ error: 'not found' }, 404)
      return json(await moderateUser(user, username, body.action, body.reason))
    }
    if (path === 'account/banner') {
      if (rateLimited(`banner:${user.id}`, 10, 60_000)) return json({ error: 'slow down' }, 429)
      const raw = body.bannerUrl === undefined ? body.banner : body.bannerUrl
      const bannerUrl = raw == null || raw === '' ? null : parseBannerUpload(raw)
      await saveBanner(user.id, bannerUrl)
      return json({ bannerUrl })
    }
    if (path === 'account/profile') {
      return json(await updateShopProfile(user, body))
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
    if (path.startsWith('admin/chat/')) {
      const id = path.slice('admin/chat/'.length)
      if (!id || id.includes('/')) return json({ error: 'not found' }, 404)
      if (rateLimited(`chat-delete:${user.id}`, 30, 60_000)) return json({ error: 'slow down' }, 429)
      await adminDeleteChatMessage(user, id)
      return json({ ok: true })
    }
    if (path.startsWith('chat/')) {
      const id = path.slice('chat/'.length)
      if (!id || id.includes('/') || id === 'delete') return json({ error: 'not found' }, 404)
      if (rateLimited(`chat-delete:${user.id}`, 30, 60_000)) return json({ error: 'slow down' }, 429)
      await deleteChatMessage(user, id)
      return json({ ok: true })
    }
    if (path.startsWith('watchlist/')) {
      const listingId = path.slice('watchlist/'.length)
      if (!listingId || listingId.includes('/')) return json({ error: 'not found' }, 404)
      return json(await unsaveListing(user, listingId))
    }
    if (path.startsWith('sellers/') && path.endsWith('/follow')) {
      const username = decodeURIComponent(path.slice('sellers/'.length, -'/follow'.length))
      if (!username || username.includes('/')) return json({ error: 'not found' }, 404)
      return json(await unfollowSeller(user, username))
    }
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
