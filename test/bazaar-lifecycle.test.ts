import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, unlinkSync } from 'node:fs'
import { insertTestUser, TEST_MULTISIG_ADDRESS } from './bazaar-fixtures.ts'

const dbPath = `/tmp/bazaar-lifecycle-${process.pid}.sqlite`

function resetDbFiles() {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      unlinkSync(`${dbPath}${suffix}`)
    } catch {
      // Fresh file for this process.
    }
  }
}

function prepareEnv() {
  delete process.env.DATABASE_URL
  delete process.env.POSTGRES_URL
  process.env.BAZAAR_DB_PATH = dbPath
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

const LISTING = {
  title: 'Lifecycle field pouch',
  summary: 'Physical pouch for lifecycle tests.',
  description: 'A fixture listing used to confirm stock, expiry, cancel, and seller order filters.',
  category: 'products',
  deliveryType: 'physical',
  priceXmr: '0.21',
  paymentDirect: true,
  paymentEscrow: false,
  stock: 1
}

test('paying an order decrements stock and marks a 1-of-1 listing sold', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  resetDbFiles()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const service = await import('../src/lib/bazaar/service.ts')
    await db.bazaarStore()
    const seller = await insertTestUser(db, { id: 'usr_life_seller0001', username: 'life_seller' })
    const buyer = await insertTestUser(db, { id: 'usr_life_buyer00001', username: 'life_buyer' })
    const listingId = await service.createListing(seller, { ...LISTING, xmrAddress: seller.xmr_address, stock: 1 })
    const orderId = await service.createOrder(buyer, { listingId, paymentMode: 'direct' })
    await assert.rejects(() => service.createOrder(buyer, { listingId, paymentMode: 'direct' }), /out of stock/)
    await service.markPaid(orderId, listingId, 'a'.repeat(64))
    const listing = await db.sqlGet<{ stock: number; status: string }>('select stock, status from listings where id = ?', [listingId])
    assert.equal(Number(listing?.stock), 0)
    assert.equal(listing?.status, 'sold')
    const order = await db.sqlGet<{ status: string }>('select status from orders where id = ?', [orderId])
    assert.equal(order?.status, 'payment_verified')
    await service.markPaid(orderId, listingId, 'b'.repeat(64))
    const again = await db.sqlGet<{ stock: number }>('select stock from listings where id = ?', [listingId])
    assert.equal(Number(again?.stock), 0)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('unpaid orders expire after 24h and buyer or seller can cancel before payment', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const service = await import('../src/lib/bazaar/service.ts')
    await db.bazaarStore()
    const seller = await insertTestUser(db, { id: 'usr_life_seller0002', username: 'life_seller2' })
    const buyer = await insertTestUser(db, { id: 'usr_life_buyer00002', username: 'life_buyer2' })
    const stranger = await insertTestUser(db, { id: 'usr_life_other00002', username: 'life_other2' })
    const listingId = await service.createListing(seller, { ...LISTING, title: 'Cancelable pouch', xmrAddress: seller.xmr_address, stock: 3 })
    const staleId = await service.createOrder(buyer, { listingId, paymentMode: 'direct' })
    const paidId = await service.createOrder(buyer, { listingId, paymentMode: 'direct' })
    await service.markPaid(paidId, listingId, 'c'.repeat(64))
    const old = new Date(Date.now() - service.UNPAID_ORDER_TTL_MS - 60_000).toISOString()
    await db.sqlRun('update orders set created_at = ? where id = ?', [old, staleId])
    await db.sqlRun('update orders set created_at = ? where id = ?', [old, paidId])
    await service.expireStaleOrders()
    const stale = await db.sqlGet<{ status: string }>('select status from orders where id = ?', [staleId])
    const paid = await db.sqlGet<{ status: string }>('select status from orders where id = ?', [paidId])
    assert.equal(stale?.status, 'expired')
    assert.equal(paid?.status, 'payment_verified')

    const cancelId = await service.createOrder(buyer, { listingId, paymentMode: 'direct' })
    await assert.rejects(() => service.cancelOrder(stranger, cancelId), /buyer or seller/)
    await service.cancelOrder(buyer, cancelId)
    const cancelled = await db.sqlGet<{ status: string }>('select status from orders where id = ?', [cancelId])
    assert.equal(cancelled?.status, 'cancelled')
    await assert.rejects(() => service.cancelOrder(seller, paidId), /unpaid/)
    const stillPaid = await db.sqlGet<{ status: string }>('select status from orders where id = ?', [paidId])
    assert.equal(stillPaid?.status, 'payment_verified')
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('incoming seller orders exclude purchases by the same account', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const service = await import('../src/lib/bazaar/service.ts')
    await db.bazaarStore()
    const seller = await insertTestUser(db, { id: 'usr_life_seller0003', username: 'life_seller3' })
    const buyer = await insertTestUser(db, { id: 'usr_life_buyer00003', username: 'life_buyer3' })
    const sellerListing = await service.createListing(seller, { ...LISTING, title: 'Seller stock pouch', xmrAddress: seller.xmr_address, stock: 2 })
    const buyerListing = await service.createListing(buyer, { ...LISTING, title: 'Buyer stock pouch', xmrAddress: buyer.xmr_address, stock: 2 })
    const incomingId = await service.createOrder(buyer, { listingId: sellerListing, paymentMode: 'direct' })
    const purchaseId = await service.createOrder(seller, { listingId: buyerListing, paymentMode: 'direct' })
    const incoming = await service.listIncomingOrders(seller)
    assert.equal(incoming.some(row => row.id === incomingId && row.seller_id === seller.id), true)
    assert.equal(incoming.some(row => row.id === purchaseId), false)
    const all = await service.listOrders(seller)
    assert.equal(all.some(row => row.id === purchaseId), true)
    const sellUi = readFileSync(new URL('../src/components/bazaar/sell.tsx', import.meta.url), 'utf8')
    assert.match(sellUi, /orders\?role=seller/)
    assert.match(sellUi, /seller_id === me\.user\.id/)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('account bio, password, and logout-all stay authenticated and scoped', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const auth = await import('../src/lib/bazaar/auth.ts')
    const pgp = await import('../src/lib/bazaar/pgp.ts')
    const route = await import('../src/app/api/bazaar/[...path]/route.ts')
    const service = await import('../src/lib/bazaar/service.ts')
    await db.bazaarStore()
    const user = await insertTestUser(db, { id: 'usr_life_account001', username: 'life_account' })
    const token = await auth.createSession(user.id)
    const other = await auth.createSession(user.id)

    const bio = await route.POST(
      browserRequest('account/bio', { method: 'POST', token, body: JSON.stringify({ bio: 'Trades physical goods for XMR.' }) }),
      { params: Promise.resolve({ path: ['account', 'bio'] }) }
    )
    assert.equal(bio.status, 200)
    const stored = await db.sqlGet<{ bio: string }>('select bio from users where id = ?', [user.id])
    assert.equal(stored?.bio, 'Trades physical goods for XMR.')
    await assert.rejects(() => service.updateBio(user, 'abandon ability able about above absent absorb abstract absurd abuse access accident'), /seed phrase/)

    const wrong = await route.POST(
      browserRequest('account/password', {
        method: 'POST',
        token,
        body: JSON.stringify({ currentPassword: 'nope-nope', newPassword: 'new-fixture-pass' })
      }),
      { params: Promise.resolve({ path: ['account', 'password'] }) }
    )
    assert.equal(wrong.status, 400)
    const changed = await route.POST(
      browserRequest('account/password', {
        method: 'POST',
        token,
        body: JSON.stringify({ currentPassword: 'fixture-pass-1', newPassword: 'new-fixture-pass' })
      }),
      { params: Promise.resolve({ path: ['account', 'password'] }) }
    )
    assert.equal(changed.status, 200)
    const hash = await db.sqlGet<{ password_hash: string }>('select password_hash from users where id = ?', [user.id])
    assert.equal(auth.verifyPassword('new-fixture-pass', hash?.password_hash || ''), true)

    await db.sqlRun('update users set password_hash = ? where id = ?', [pgp.disabledPasswordHash(), user.id])
    const set = await route.POST(
      browserRequest('account/password', { method: 'POST', token, body: JSON.stringify({ newPassword: 'pgp-only-pass' }) }),
      { params: Promise.resolve({ path: ['account', 'password'] }) }
    )
    assert.equal(set.status, 200)

    const logout = await route.POST(browserRequest('auth/logout-all', { method: 'POST', token, body: '{}' }), {
      params: Promise.resolve({ path: ['auth', 'logout-all'] })
    })
    assert.equal(logout.status, 200)
    assert.equal(await auth.userFromToken(token), null)
    assert.equal(await auth.userFromToken(other), null)
    const remaining = await db.sqlGet<{ n: number }>('select count(*) as n from sessions where user_id = ?', [user.id])
    assert.equal(Number(remaining?.n), 0)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('escrow multisig address locks after a participant signs off', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const service = await import('../src/lib/bazaar/service.ts')
    await db.bazaarStore()
    const buyer = await insertTestUser(db, { id: 'usr_life_escrow_b01', username: 'life_escrow_b' })
    const seller = await insertTestUser(db, { id: 'usr_life_escrow_s01', username: 'life_escrow_s' })
    const mediator = await insertTestUser(db, { id: 'usr_life_escrow_m01', username: 'life_escrow_m' })
    await db.sqlRun(
      'insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages, active) values (?, ?, ?, ?, ?, ?, ?, 1)',
      ['med_lifeescrow0001', mediator.id, 'Life Desk', 'Fixture mediator for signoff lock checks.', '1%', 'Remote', 'English']
    )
    const listingId = await service.createListing(seller, {
      ...LISTING,
      title: 'Escrow lock pouch',
      paymentDirect: false,
      paymentEscrow: true,
      xmrAddress: seller.xmr_address
    })
    const orderId = await service.createOrder(buyer, { listingId, paymentMode: 'escrow', mediatorId: 'med_lifeescrow0001' })
    await service.updateEscrow(buyer, orderId, { multisigAddress: TEST_MULTISIG_ADDRESS })
    await service.updateEscrow(buyer, orderId, { payload: 'buyer-sync', signoff: true })
    await assert.rejects(
      () => service.updateEscrow(seller, orderId, { multisigAddress: '44i9hHHPSzLKmHvFPbbgF1YQ7SKkQTkmFDV54FeAa2G5VBcR7gBRmUhE7ypnxJDFC5eJUx9h78jQLV8RH88dC2o3JCgG7Sw' }),
      /Clear participant signoffs|locked/
    )
    const locked = await db.sqlGet<{ multisig_address: string }>('select multisig_address from escrow where order_id = ?', [orderId])
    assert.equal(locked?.multisig_address, TEST_MULTISIG_ADDRESS)
    await service.updateEscrow(buyer, orderId, { clearSignoff: true })
    await service.updateEscrow(seller, orderId, { multisigAddress: TEST_MULTISIG_ADDRESS })
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('bazaar share metadata falls back when a listing or seller is missing', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const metadata = await import('../src/lib/bazaar/metadata.ts')
    await db.bazaarStore()
    const missingListing = await metadata.listingShareMetadata('lst_doesnotexist0001')
    assert.equal(missingListing.title, metadata.BAZAAR_TITLE)
    const missingSeller = await metadata.sellerShareMetadata('nobody_here')
    assert.equal(missingSeller.title, metadata.BAZAAR_TITLE)
    const layoutMeta = metadata.bazaarLayoutMetadata()
    const images = layoutMeta.openGraph?.images
    const first = Array.isArray(images) ? images[0] : images
    const imageUrl = first && typeof first === 'object' && 'url' in first ? String(first.url) : String(first ?? '')
    assert.equal(imageUrl, 'https://www.leprechaunswap.io/bazaar-og-image.png')
    const layout = readFileSync(new URL('../src/app/bazaar/layout.tsx', import.meta.url), 'utf8')
    assert.match(layout, /bazaarLayoutMetadata/)
    const orderUi = readFileSync(new URL('../src/components/bazaar/order.tsx', import.meta.url), 'utf8')
    assert.equal(orderUi.includes('PGP armored block'), false)
    assert.equal(orderUi.includes('BEGIN PGP MESSAGE-----\\n${message}'), false)
    assert.match(orderUi, /encryptInBrowser/)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})
