import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, unlinkSync } from 'node:fs'
import { insertTestUser, TEST_XMR_ADDRESS } from './bazaar-fixtures.ts'

const dbPath = `/tmp/bazaar-admin-${process.pid}.sqlite`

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

test('isBazaarAdminUsername is true only for snifflz, case-insensitive', async () => {
  const auth = await import('../src/lib/bazaar/auth.ts')
  assert.equal(auth.isBazaarAdminUsername('snifflz'), true)
  assert.equal(auth.isBazaarAdminUsername('Snifflz'), true)
  assert.equal(auth.isBazaarAdminUsername(' SNIFFLZ '), true)
  assert.equal(auth.isBazaarAdminUsername('snifflz2'), false)
  assert.equal(auth.isBazaarAdminUsername('admin'), false)
  assert.equal(auth.isBazaarAdminUsername('buyer'), false)
  assert.equal(auth.isBazaarAdminUsername(''), false)

  const admin = auth.publicUser({
    id: 'usr_admin',
    username: 'snifflz',
    pgp_public_key: null,
    pgp_fingerprint: null,
    xmr_address: null,
    bio: '',
    bonded: 0,
    bond_xmr: '0',
    completed_trades: 0
  })
  const other = auth.publicUser({
    id: 'usr_other',
    username: 'other_seller',
    pgp_public_key: null,
    pgp_fingerprint: null,
    xmr_address: null,
    bio: '',
    bonded: 0,
    bond_xmr: '0',
    completed_trades: 0
  })
  assert.equal(admin.isAdmin, true)
  assert.equal(other.isAdmin, false)
})

test('bazaar APIs mark snifflz as admin and reject spoofed client flags', { concurrency: false }, async () => {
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

    const admin = await insertTestUser(db, { id: 'usr_admin_snifflz01', username: 'snifflz' })
    const seller = await insertTestUser(db, { id: 'usr_admin_seller001', username: 'plain_seller' })
    const buyer = await insertTestUser(db, { id: 'usr_admin_buyer0001', username: 'plain_buyer' })
    await db.sqlRun(
      'insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages, active) values (?, ?, ?, ?, ?, ?, ?, 1)',
      ['med_snifflz', admin.id, 'snifflz', 'Independent 2-of-3 Monero multisig escrow mediator on Leprechaun Bazaar.', '1% dispute fee', 'US', 'English']
    )
    await db.sqlRun(
      'insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages, active) values (?, ?, ?, ?, ?, ?, ?, 1)',
      ['med_plainseller', seller.id, 'Plain Desk', 'Independent coordinator for first-time escrow trades.', '1% dispute fee', 'US', 'English']
    )

    const adminListingId = await service.createListing(admin, {
      title: 'Admin sample listing',
      summary: 'A listing sold by the bazaar admin.',
      description: 'Fixture listing used to confirm sellerIsAdmin is true only for the snifflz account.',
      category: 'products',
      deliveryType: 'physical',
      priceXmr: '0.12',
      xmrAddress: TEST_XMR_ADDRESS,
      paymentDirect: true
    })
    const otherListingId = await service.createListing(seller, {
      title: 'Plain seller listing',
      summary: 'A listing sold by a regular seller.',
      description: 'Fixture listing used to confirm sellerIsAdmin stays false for every other seller.',
      category: 'products',
      deliveryType: 'physical',
      priceXmr: '0.08',
      xmrAddress: TEST_XMR_ADDRESS,
      paymentDirect: true
    })

    const adminToken = await auth.createSession(admin.id)
    const buyerToken = await auth.createSession(buyer.id)

    const meAdmin = await route.GET(browserRequest('me', { token: adminToken }), { params: Promise.resolve({ path: ['me'] }) })
    assert.equal(meAdmin.status, 200)
    const meAdminBody = (await jsonOf(meAdmin)).user as { username: string; isAdmin: boolean }
    assert.equal(meAdminBody.username, 'snifflz')
    assert.equal(meAdminBody.isAdmin, true)

    const meBuyer = await route.GET(browserRequest('me', { token: buyerToken }), { params: Promise.resolve({ path: ['me'] }) })
    const meBuyerBody = (await jsonOf(meBuyer)).user as { username: string; isAdmin: boolean }
    assert.equal(meBuyerBody.username, 'plain_buyer')
    assert.equal(meBuyerBody.isAdmin, false)

    const adminProfile = await route.GET(new Request('http://127.0.0.1/api/bazaar/sellers/snifflz'), {
      params: Promise.resolve({ path: ['sellers', 'snifflz'] })
    })
    assert.equal(adminProfile.status, 200)
    const adminProfileBody = (await jsonOf(adminProfile)).profile as { username: string; isAdmin: boolean }
    assert.equal(adminProfileBody.username, 'snifflz')
    assert.equal(adminProfileBody.isAdmin, true)

    const otherProfile = await route.GET(new Request('http://127.0.0.1/api/bazaar/sellers/plain_seller'), {
      params: Promise.resolve({ path: ['sellers', 'plain_seller'] })
    })
    const otherProfileBody = (await jsonOf(otherProfile)).profile as { username: string; isAdmin: boolean }
    assert.equal(otherProfileBody.username, 'plain_seller')
    assert.equal(otherProfileBody.isAdmin, false)

    const postedAdmin = await route.POST(
      browserRequest('chat', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ body: 'admin checking in', isAdmin: false, username: 'plain_buyer' })
      }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(postedAdmin.status, 200)
    const postedAdminMessage = (await jsonOf(postedAdmin)).message as { username: string; isAdmin: boolean }
    assert.equal(postedAdminMessage.username, 'snifflz')
    assert.equal(postedAdminMessage.isAdmin, true)

    const postedBuyer = await route.POST(
      browserRequest('chat', {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({ body: 'buyer checking in', isAdmin: true, username: 'snifflz' })
      }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(postedBuyer.status, 200)
    const postedBuyerMessage = (await jsonOf(postedBuyer)).message as { username: string; isAdmin: boolean }
    assert.equal(postedBuyerMessage.username, 'plain_buyer')
    assert.equal(postedBuyerMessage.isAdmin, false)

    const chat = await route.GET(browserRequest('chat', { token: buyerToken }), { params: Promise.resolve({ path: ['chat'] }) })
    const chatBody = (await chat.json()) as { messages: Array<{ username: string; isAdmin: boolean }> }
    const adminChat = chatBody.messages.find(item => item.username === 'snifflz')
    const buyerChat = chatBody.messages.find(item => item.username === 'plain_buyer')
    assert.equal(adminChat?.isAdmin, true)
    assert.equal(buyerChat?.isAdmin, false)

    const mediators = await route.GET(new Request('http://127.0.0.1/api/bazaar/mediators'), {
      params: Promise.resolve({ path: ['mediators'] })
    })
    const mediatorsBody = (await mediators.json()) as {
      mediators: Array<{ id: string; username: string; isAdmin: boolean }>
    }
    const adminMediator = mediatorsBody.mediators.find(item => item.id === 'med_snifflz')
    const otherMediator = mediatorsBody.mediators.find(item => item.id === 'med_plainseller')
    assert.equal(adminMediator?.username, 'snifflz')
    assert.equal(adminMediator?.isAdmin, true)
    assert.equal(otherMediator?.username, 'plain_seller')
    assert.equal(otherMediator?.isAdmin, false)

    const listings = await route.GET(new Request('http://127.0.0.1/api/bazaar/listings'), {
      params: Promise.resolve({ path: ['listings'] })
    })
    const listingsBody = (await listings.json()) as {
      listings: Array<{ id: string; seller: string; sellerIsAdmin: boolean }>
    }
    const adminCard = listingsBody.listings.find(item => item.id === adminListingId)
    const otherCard = listingsBody.listings.find(item => item.id === otherListingId)
    assert.equal(adminCard?.seller, 'snifflz')
    assert.equal(adminCard?.sellerIsAdmin, true)
    assert.equal(otherCard?.seller, 'plain_seller')
    assert.equal(otherCard?.sellerIsAdmin, false)

    const adminListing = await route.GET(new Request(`http://127.0.0.1/api/bazaar/listings/${adminListingId}`), {
      params: Promise.resolve({ path: ['listings', adminListingId] })
    })
    const adminListingBody = (await jsonOf(adminListing)).listing as { seller: string; sellerIsAdmin: boolean }
    assert.equal(adminListingBody.seller, 'snifflz')
    assert.equal(adminListingBody.sellerIsAdmin, true)

    const otherListing = await route.GET(new Request(`http://127.0.0.1/api/bazaar/listings/${otherListingId}`), {
      params: Promise.resolve({ path: ['listings', otherListingId] })
    })
    const otherListingBody = (await jsonOf(otherListing)).listing as { seller: string; sellerIsAdmin: boolean }
    assert.equal(otherListingBody.seller, 'plain_seller')
    assert.equal(otherListingBody.sellerIsAdmin, false)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('admin badge UI reads server flags and keeps CSP-safe shimmer CSS', () => {
  const badge = readFileSync(new URL('../src/components/bazaar/admin-badge.tsx', import.meta.url), 'utf8')
  const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8')
  const seller = readFileSync(new URL('../src/components/bazaar/seller.tsx', import.meta.url), 'utf8')
  const chat = readFileSync(new URL('../src/components/bazaar/chat.tsx', import.meta.url), 'utf8')
  const mediators = readFileSync(new URL('../src/components/bazaar/mediators.tsx', import.meta.url), 'utf8')
  const browse = readFileSync(new URL('../src/components/bazaar/browse.tsx', import.meta.url), 'utf8')
  const listing = readFileSync(new URL('../src/components/bazaar/listing.tsx', import.meta.url), 'utf8')
  const account = readFileSync(new URL('../src/components/bazaar/account.tsx', import.meta.url), 'utf8')

  assert.match(badge, /Admin/)
  assert.equal(badge.includes('style='), false)
  assert.equal(badge.includes('dangerouslySetInnerHTML'), false)
  assert.match(css, /\.bazaar-admin-badge/)
  assert.match(css, /bazaar-admin-sheen/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.match(css, /rgba\(245, 158, 11, 0\.28\)/)
  assert.match(seller, /profile\.isAdmin \? <AdminBadge size="md" \/>/)
  assert.match(chat, /message\.isAdmin \? <AdminBadge size="sm" \/>/)
  assert.match(mediators, /mediator\.isAdmin \? <AdminBadge size="sm" \/>/)
  assert.match(browse, /listing\.sellerIsAdmin \? <AdminBadge size="sm" \/>/)
  assert.match(listing, /listing\.sellerIsAdmin \? <AdminBadge size="sm" \/>/)
  assert.match(account, /me\.user\.isAdmin \? <AdminBadge size="sm" \/>/)
  for (const source of [seller, chat, mediators, browse, listing, account]) {
    assert.equal(source.includes("username === 'snifflz'"), false)
    assert.equal(source.includes('username === "snifflz"'), false)
  }
})
