import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, unlinkSync } from 'node:fs'
import * as openpgp from 'openpgp'
import { insertTestUser, TEST_XMR_ADDRESS } from './bazaar-fixtures.ts'
import { multiplyXmr } from '../src/lib/bazaar/money.ts'
import { parseBannerImage } from '../src/lib/bazaar/image.ts'

const dbPath = `/tmp/bazaar-upgrade-${process.pid}.sqlite`

const PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

function resetDbFiles() {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      unlinkSync(`${dbPath}${suffix}`)
    } catch {
      // Fresh file for this process.
    }
  }
}

function browserRequest(path: string, init: RequestInit & { token?: string } = {}) {
  const headers = new Headers(init.headers)
  headers.set('origin', 'http://127.0.0.1')
  headers.set('host', '127.0.0.1')
  headers.set('sec-fetch-site', 'same-origin')
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
  if (init.token) headers.set('cookie', `lb_bazaar=${init.token}`)
  return new Request(`http://127.0.0.1/api/bazaar/${path}`, { ...init, headers })
}

async function jsonOf(response: Response) {
  return (await response.json()) as Record<string, unknown>
}

const LISTING = {
  title: 'Upgrade field pouch',
  summary: 'Physical pouch for marketplace upgrade tests.',
  description: 'A fixture listing used to confirm reviews, offers, quantity, search, watchlist, and shop polish.',
  category: 'products',
  deliveryType: 'physical',
  priceXmr: '0.20',
  paymentDirect: true,
  paymentEscrow: true,
  stock: 4,
  shipsFrom: 'Oregon'
}

test('bazaar pages swap the site header mark for the bazaar logo', () => {
  const header = readFileSync(new URL('../src/components/header/header.tsx', import.meta.url), 'utf8')
  assert.match(header, /usePathname/)
  assert.match(header, /\/bazaar-logo\.png/)
  assert.match(header, /alt="Leprechaun Bazaar"/)
  assert.match(header, /href=\{bazaar \? '\/bazaar' : logoHref\(\)\}/)
  assert.match(header, /Leprechaun Swap/)
  assert.match(header, /logo-mark\.png/)
  assert.match(header, /t\('swap'\)/)
  assert.match(header, /t\('market'\)/)
  assert.match(header, /href="\/"/)
  assert.match(header, /href="\/bazaar"/)
  assert.match(header, /aria-current=\{bazaar \? 'page' : undefined\}/)
})

test('quantity totals stay on 12-decimal XMR units', () => {
  assert.equal(multiplyXmr('0.20', 1), '0.2')
  assert.equal(multiplyXmr('0.20', 3), '0.6')
  assert.equal(multiplyXmr('0.000000000001', 2), '0.000000000002')
})

test('shop banners reuse avatar magic-byte checks', () => {
  assert.equal(parseBannerImage(PNG_1X1)?.startsWith('data:image/png;base64,'), true)
  assert.throws(() => parseBannerImage('https://evil.example/banner.png'), /PNG, JPEG, or WebP/)
  assert.throws(() => parseBannerImage('data:image/svg+xml;base64,PHN2Zy8+'), /PNG, JPEG, or WebP/)
})

test('marketplace upgrade covers reviews, moderation, search, notices, offers, follows, and PGP proofs', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  delete process.env.DATABASE_URL
  delete process.env.POSTGRES_URL
  process.env.BAZAAR_DB_PATH = dbPath
  resetDbFiles()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const auth = await import('../src/lib/bazaar/auth.ts')
    const service = await import('../src/lib/bazaar/service.ts')
    const route = await import('../src/app/api/bazaar/[...path]/route.ts')
    await db.bazaarStore()

    const schema = readFileSync(new URL('../src/lib/bazaar/db.ts', import.meta.url), 'utf8')
    for (const table of ['bazaar_reviews', 'bazaar_notifications', 'bazaar_offers', 'bazaar_watchlist', 'bazaar_follows']) {
      assert.equal(schema.includes(`create table if not exists ${table}`), true)
    }
    assert.match(schema, /alter table users add column if not exists is_banned boolean not null default false/)
    assert.match(schema, /alter table listings add column if not exists hidden_by_admin boolean not null default false/)
    const userColumns = await db.sqlAll<{ name: string }>('pragma table_info(users)')
    for (const column of ['is_banned', 'is_muted', 'ban_reason', 'banner_url', 'shipping_policy', 'pgp_identity_proof']) {
      assert.equal(userColumns.some(item => item.name === column), true, column)
    }

    const admin = await insertTestUser(db, { id: 'usr_up_admin000001', username: 'snifflz' })
    const seller = await insertTestUser(db, { id: 'usr_up_seller00001', username: 'upgrade_seller' })
    const buyer = await insertTestUser(db, { id: 'usr_up_buyer000001', username: 'upgrade_buyer' })
    const other = await insertTestUser(db, { id: 'usr_up_other000001', username: 'upgrade_other' })
    const listingId = await service.createListing(seller, { ...LISTING, xmrAddress: TEST_XMR_ADDRESS })
    const otherListingId = await service.createListing(other, {
      ...LISTING,
      title: 'Desert field pouch',
      shipsFrom: 'Arizona',
      priceXmr: '0.50',
      xmrAddress: TEST_XMR_ADDRESS
    })

    const adminToken = await auth.createSession(admin.id)
    const sellerToken = await auth.createSession(seller.id)
    const buyerToken = await auth.createSession(buyer.id)
    const otherToken = await auth.createSession(other.id)

    const searched = await service.searchListings({ q: 'oregon', region: 'oreg', minXmr: '0.10', maxXmr: '0.30', paymentMode: 'escrow', sort: 'rating' })
    assert.equal(searched.some(item => item.id === listingId), true)
    assert.equal(searched.some(item => item.id === otherListingId), false)
    const cheap = await service.searchListings({ sort: 'price_asc' })
    assert.equal(cheap[0]?.id, listingId)

    const hideDenied = await route.POST(browserRequest(`admin/listings/${listingId}/hide`, { method: 'POST', token: buyerToken, body: '{}' }), {
      params: Promise.resolve({ path: ['admin', 'listings', listingId, 'hide'] })
    })
    assert.equal(hideDenied.status, 403)

    const selfBan = await route.POST(
      browserRequest('admin/users/snifflz/moderate', { method: 'POST', token: adminToken, body: JSON.stringify({ action: 'ban' }) }),
      { params: Promise.resolve({ path: ['admin', 'users', 'snifflz', 'moderate'] }) }
    )
    assert.equal(selfBan.status, 403)

    const muted = await route.POST(
      browserRequest(`admin/users/${seller.username}/moderate`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ action: 'mute', reason: 'cool down' })
      }),
      { params: Promise.resolve({ path: ['admin', 'users', seller.username, 'moderate'] }) }
    )
    assert.equal(muted.status, 200)
    const mutedChat = await route.POST(browserRequest('chat', { method: 'POST', token: sellerToken, body: JSON.stringify({ body: 'muted hello' }) }), {
      params: Promise.resolve({ path: ['chat'] })
    })
    assert.equal(mutedChat.status, 403)

    const banned = await route.POST(
      browserRequest(`admin/users/${other.username}/moderate`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ action: 'ban', reason: 'spam' })
      }),
      { params: Promise.resolve({ path: ['admin', 'users', other.username, 'moderate'] }) }
    )
    assert.equal(banned.status, 200)
    const bannedLogin = await route.POST(
      browserRequest('auth/login', { method: 'POST', body: JSON.stringify({ username: other.username, password: 'fixture-pass-1' }) }),
      { params: Promise.resolve({ path: ['auth', 'login'] }) }
    )
    assert.equal(bannedLogin.status, 403)
    const bannedOffer = await route.POST(
      browserRequest(`listings/${listingId}/offers`, {
        method: 'POST',
        token: otherToken,
        body: JSON.stringify({ offeredXmr: '0.15', quantity: 1 })
      }),
      { params: Promise.resolve({ path: ['listings', listingId, 'offers'] }) }
    )
    assert.equal(bannedOffer.status === 401 || bannedOffer.status === 403, true)

    const hidden = await route.POST(browserRequest(`admin/listings/${otherListingId}/hide`, { method: 'POST', token: adminToken, body: '{}' }), {
      params: Promise.resolve({ path: ['admin', 'listings', otherListingId, 'hide'] })
    })
    assert.equal(hidden.status, 200)
    const publicList = await service.searchListings({})
    assert.equal(publicList.some(item => item.id === otherListingId), false)

    const mention = await route.POST(
      browserRequest('chat', { method: 'POST', token: buyerToken, body: JSON.stringify({ body: 'hello @upgrade_seller' }) }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(mention.status, 200)
    const sellerNotes = await route.GET(browserRequest('notifications', { token: sellerToken }), {
      params: Promise.resolve({ path: ['notifications'] })
    })
    const sellerNotesBody = (await jsonOf(sellerNotes)) as { unread: number; notifications: Array<{ type: string }> }
    assert.equal(sellerNotesBody.unread >= 1, true)
    assert.equal(sellerNotesBody.notifications.some(item => item.type === 'mention'), true)

    const unsignedNotes = await route.GET(new Request('http://127.0.0.1/api/bazaar/notifications'), {
      params: Promise.resolve({ path: ['notifications'] })
    })
    assert.equal(unsignedNotes.status, 401)

    const offerRes = await route.POST(
      browserRequest(`listings/${listingId}/offers`, {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({ offeredXmr: '0.18', quantity: 2, note: 'Can you do two?' })
      }),
      { params: Promise.resolve({ path: ['listings', listingId, 'offers'] }) }
    )
    assert.equal(offerRes.status, 200)
    const offer = (await jsonOf(offerRes)).offer as { id: string; status: string }
    assert.equal(offer.status, 'pending')

    const listedOffers = await route.GET(browserRequest('offers', { token: sellerToken }), { params: Promise.resolve({ path: ['offers'] }) })
    const listedOffersBody = (await jsonOf(listedOffers)) as { incoming: Array<{ id: string }> }
    assert.equal(listedOffersBody.incoming.some(item => item.id === offer.id), true)

    const accepted = await route.POST(
      browserRequest(`offers/${offer.id}/respond`, { method: 'POST', token: sellerToken, body: JSON.stringify({ action: 'accept' }) }),
      { params: Promise.resolve({ path: ['offers', offer.id, 'respond'] }) }
    )
    assert.equal(accepted.status, 200)

    const orderRes = await route.POST(
      browserRequest('orders', {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({ listingId, paymentMode: 'direct', offerId: offer.id })
      }),
      { params: Promise.resolve({ path: ['orders'] }) }
    )
    assert.equal(orderRes.status, 200)
    const orderId = String((await jsonOf(orderRes)).id)
    const orderRow = await db.sqlGet<{ quantity: number; amount_xmr: string }>('select quantity, amount_xmr from orders where id = ?', [orderId])
    assert.equal(Number(orderRow?.quantity), 2)
    assert.equal(String(orderRow?.amount_xmr).startsWith('0.18'), true)

    const reuse = await route.POST(
      browserRequest('orders', {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({ listingId, paymentMode: 'direct', offerId: offer.id })
      }),
      { params: Promise.resolve({ path: ['orders'] }) }
    )
    assert.equal(reuse.status, 400)

    await service.markPaid(orderId, listingId, 'c'.repeat(64))
    const stock = await db.sqlGet<{ stock: number }>('select stock from listings where id = ?', [listingId])
    assert.equal(Number(stock?.stock), 2)

    const sellerReview = await route.POST(
      browserRequest(`orders/${orderId}/review`, {
        method: 'POST',
        token: sellerToken,
        body: JSON.stringify({ rating: 5, comment: 'Should not work' })
      }),
      { params: Promise.resolve({ path: ['orders', orderId, 'review'] }) }
    )
    assert.equal(sellerReview.status, 403)

    const seedReview = await route.POST(
      browserRequest(`orders/${orderId}/review`, {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({
          rating: 5,
          comment: 'abandon ability able about above absent absorb abstract absurd abuse access accident'
        })
      }),
      { params: Promise.resolve({ path: ['orders', orderId, 'review'] }) }
    )
    assert.equal(seedReview.status, 400)

    const review = await route.POST(
      browserRequest(`orders/${orderId}/review`, {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({ rating: 5, comment: 'Packed well and arrived as described.' })
      }),
      { params: Promise.resolve({ path: ['orders', orderId, 'review'] }) }
    )
    assert.equal(review.status, 200)
    const duplicate = await route.POST(
      browserRequest(`orders/${orderId}/review`, {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({ rating: 4, comment: 'Trying a second review.' })
      }),
      { params: Promise.resolve({ path: ['orders', orderId, 'review'] }) }
    )
    assert.equal(duplicate.status, 409)

    const profile = await route.GET(browserRequest(`sellers/${seller.username}`, { token: buyerToken }), {
      params: Promise.resolve({ path: ['sellers', seller.username] })
    })
    const profileBody = (await jsonOf(profile)).profile as { reviewCount: number; avgRating: string; recentReviews: unknown[] }
    assert.equal(profileBody.reviewCount, 1)
    assert.equal(profileBody.avgRating, '5.0')
    assert.equal(profileBody.recentReviews.length, 1)

    const listingCard = await service.getListing(listingId)
    assert.equal(listingCard?.sellerReviewCount, 1)
    assert.equal(listingCard?.sellerAvgRating, '5.0')

    const followSelf = await route.POST(browserRequest(`sellers/${buyer.username}/follow`, { method: 'POST', token: buyerToken, body: '{}' }), {
      params: Promise.resolve({ path: ['sellers', buyer.username, 'follow'] })
    })
    assert.equal(followSelf.status, 400)
    const follow = await route.POST(browserRequest(`sellers/${seller.username}/follow`, { method: 'POST', token: buyerToken, body: '{}' }), {
      params: Promise.resolve({ path: ['sellers', seller.username, 'follow'] })
    })
    assert.equal(follow.status, 200)
    const followBody = (await jsonOf(follow)) as { followerCount: number; isFollowing: boolean }
    assert.equal(followBody.isFollowing, true)
    assert.equal(followBody.followerCount, 1)

    const save = await route.POST(browserRequest(`watchlist/${listingId}`, { method: 'POST', token: buyerToken, body: '{}' }), {
      params: Promise.resolve({ path: ['watchlist', listingId] })
    })
    assert.equal(save.status, 200)
    const watch = await route.GET(browserRequest('watchlist', { token: buyerToken }), { params: Promise.resolve({ path: ['watchlist'] }) })
    const watchBody = (await jsonOf(watch)) as { listings: Array<{ id: string }>; sellers: Array<{ username: string }> }
    assert.equal(watchBody.listings.some(item => item.id === listingId), true)
    assert.equal(watchBody.sellers.some(item => item.username === seller.username), true)

    const banner = await route.POST(
      browserRequest('account/banner', { method: 'POST', token: sellerToken, body: JSON.stringify({ bannerUrl: PNG_1X1 }) }),
      { params: Promise.resolve({ path: ['account', 'banner'] }) }
    )
    assert.equal(banner.status, 200)

    const keys = await openpgp.generateKey({
      type: 'ecc',
      curve: 'curve25519',
      userIDs: [{ name: 'upgrade_seller', email: 'upgrade_seller@example.test' }],
      format: 'armored'
    })
    await db.sqlRun('update users set pgp_public_key = ?, pgp_fingerprint = ? where id = ?', [
      keys.publicKey,
      'A'.repeat(40),
      seller.id
    ])
    const privateKey = await openpgp.readPrivateKey({ armoredKey: keys.privateKey })
    const signed = await openpgp.sign({
      message: await openpgp.createCleartextMessage({ text: 'I am upgrade_seller on Leprechaun Bazaar.' }),
      signingKeys: privateKey
    })
    const shop = await route.POST(
      browserRequest('account/profile', {
        method: 'POST',
        token: sellerToken,
        body: JSON.stringify({ shippingPolicy: 'Ships in 3 days. Returns accepted within 7 days.', pgpIdentityProof: signed })
      }),
      { params: Promise.resolve({ path: ['account', 'profile'] }) }
    )
    assert.equal(shop.status, 200)
    const shopBody = (await jsonOf(shop)) as { pgpProofVerified: boolean; shippingPolicy: string }
    assert.equal(shopBody.pgpProofVerified, true)
    assert.match(shopBody.shippingPolicy, /Ships in 3 days/)

    const sellerView = await service.sellerProfile(seller.username, buyer)
    assert.equal(sellerView?.pgpProofVerified, true)
    assert.equal(sellerView?.bannerUrl?.startsWith('data:image/png;base64,'), true)
    assert.equal(sellerView?.isFollowing, true)

    const readAll = await route.POST(browserRequest('notifications/read', { method: 'POST', token: sellerToken, body: JSON.stringify({ all: true }) }), {
      params: Promise.resolve({ path: ['notifications', 'read'] })
    })
    assert.equal(readAll.status, 200)
    assert.equal(((await jsonOf(readAll)) as { unread: number }).unread, 0)

    const chat = await route.POST(browserRequest('chat', { method: 'POST', token: buyerToken, body: JSON.stringify({ body: 'admin delete me' }) }), {
      params: Promise.resolve({ path: ['chat'] })
    })
    const chatId = String(((await jsonOf(chat)).message as { id: string }).id)
    const adminDelete = await route.DELETE(browserRequest(`admin/chat/${chatId}`, { method: 'DELETE', token: adminToken }), {
      params: Promise.resolve({ path: ['admin', 'chat', chatId] })
    })
    assert.equal(adminDelete.status, 200)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})
