import assert from 'node:assert/strict'
import test from 'node:test'
import { unlinkSync } from 'node:fs'
import { insertTestUser, TEST_MULTISIG_ADDRESS, TEST_XMR_ADDRESS } from './bazaar-fixtures.ts'

const dbPath = `/tmp/bazaar-mediators-${process.pid}.sqlite`
let prepared = false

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
  if (!prepared) {
    resetDbFiles()
    prepared = true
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

const PROFILE = {
  displayName: 'North Desk',
  blurb: 'Independent coordinator for first-time escrow trades.',
  feeNote: '1% dispute fee',
  region: 'US',
  languages: 'English'
}

test('snifflz is auto-registered once and is not recreated after unregister', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const cleanup = await import('../src/lib/bazaar/cleanup.ts')
    const store = await db.bazaarStore()

    await cleanup.ensureSnifflzMediator(store)
    assert.equal(await db.sqlGet('select id from users where username = ?', ['snifflz']), undefined)
    assert.equal(await db.sqlGet('select id from mediators where id = ?', ['med_snifflz']), undefined)
    const listings = await db.sqlGet<{ n: number }>('select count(*) as n from listings')
    assert.equal(Number(listings?.n), 0)

    await insertTestUser(db, { id: 'usr_snifflz0000001', username: 'snifflz' })
    await cleanup.ensureSnifflzMediator(store)
    const mediator = await db.sqlGet<{
      id: string
      display_name: string
      blurb: string
      fee_note: string
      region: string
      languages: string
    }>('select id, display_name, blurb, fee_note, region, languages from mediators where user_id = ?', ['usr_snifflz0000001'])
    assert.equal(mediator?.id, 'med_snifflz')
    assert.equal(mediator?.display_name, 'snifflz')
    assert.equal(mediator?.blurb, 'Independent 2-of-3 Monero multisig escrow mediator on Leprechaun Bazaar.')
    assert.equal(mediator?.fee_note, '1% dispute fee')
    assert.equal(mediator?.region, 'US')
    assert.equal(mediator?.languages, 'English')

    await cleanup.ensureSnifflzMediator(store)
    const again = await db.sqlGet<{ n: number }>('select count(*) as n from mediators where user_id = ?', ['usr_snifflz0000001'])
    assert.equal(Number(again?.n), 1)

    await db.sqlRun('delete from mediators where id = ?', ['med_snifflz'])
    await cleanup.ensureSnifflzMediator(store)
    assert.equal(await db.sqlGet('select id from mediators where user_id = ?', ['usr_snifflz0000001']), undefined)
    assert.equal((await db.sqlGet<{ value: string }>('select value from app_kv where key = ?', [cleanup.SNIFFLZ_MEDIATOR_FLAG]))?.value, '1')
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('mediator register, edit, and unregister require auth and validate input', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const auth = await import('../src/lib/bazaar/auth.ts')
    const service = await import('../src/lib/bazaar/service.ts')
    const route = await import('../src/app/api/bazaar/[...path]/route.ts')
    await db.bazaarStore()

    const mediatorUser = await insertTestUser(db, { id: 'usr_profile_med0001', username: 'profile_med' })
    const buyer = await insertTestUser(db, { id: 'usr_profile_buyer01', username: 'profile_buyer' })
    const seller = await insertTestUser(db, { id: 'usr_profile_seller1', username: 'profile_seller' })
    const token = await auth.createSession(mediatorUser.id)

    const unsigned = await route.POST(browserRequest('mediators', { method: 'POST', body: JSON.stringify(PROFILE) }), {
      params: Promise.resolve({ path: ['mediators'] })
    })
    assert.equal(unsigned.status, 401)

    const csrf = await route.POST(
      new Request('http://127.0.0.1/api/bazaar/mediators', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: `lb_bazaar=${token}` },
        body: JSON.stringify(PROFILE)
      }),
      { params: Promise.resolve({ path: ['mediators'] }) }
    )
    assert.equal(csrf.status, 403)

    const tooShort = await route.POST(
      browserRequest('mediators', { method: 'POST', token, body: JSON.stringify({ ...PROFILE, displayName: 'x' }) }),
      { params: Promise.resolve({ path: ['mediators'] }) }
    )
    assert.equal(tooShort.status, 400)

    const created = await route.POST(browserRequest('mediators', { method: 'POST', token, body: JSON.stringify(PROFILE) }), {
      params: Promise.resolve({ path: ['mediators'] })
    })
    assert.equal(created.status, 200)
    const createdBody = (await created.json()) as { mediator: { display_name: string; fee_note: string } }
    assert.equal(createdBody.mediator.display_name, 'North Desk')

    const updated = await route.POST(
      browserRequest('mediators', {
        method: 'POST',
        token,
        body: JSON.stringify({ ...PROFILE, feeNote: '2% dispute fee', blurb: 'Updated independent escrow coordinator for bazaar trades.' })
      }),
      { params: Promise.resolve({ path: ['mediators'] }) }
    )
    assert.equal(updated.status, 200)
    const mine = await service.myMediatorProfile(mediatorUser)
    assert.equal(mine?.fee_note, '2% dispute fee')
    assert.equal(mine?.blurb, 'Updated independent escrow coordinator for bazaar trades.')

    const listed = await service.listMediators()
    assert.equal(listed.some(row => row.username === 'profile_med'), true)

    const listingId = await service.createListing(seller, {
      title: 'Escrow profile pouch',
      summary: 'Physical pouch sold with escrow.',
      description: 'A fixture listing used to confirm a mediator cannot unregister while an escrow order is open.',
      category: 'products',
      deliveryType: 'physical',
      priceXmr: '0.33',
      xmrAddress: seller.xmr_address,
      paymentDirect: true,
      paymentEscrow: true
    })
    const mediatorRow = await db.sqlGet<{ id: string }>('select id from mediators where user_id = ?', [mediatorUser.id])
    assert.ok(mediatorRow)
    await assert.rejects(
      () => service.createOrder(mediatorUser, { listingId, paymentMode: 'escrow', mediatorId: mediatorRow.id }),
      /mediator who is not the buyer or the seller/
    )
    const orderId = await service.createOrder(buyer, { listingId, paymentMode: 'escrow', mediatorId: mediatorRow.id })
    await assert.rejects(() => service.unregisterMediator(mediatorUser), /open escrow orders/)

    const blocked = await route.DELETE(browserRequest('mediators', { method: 'DELETE', token }), {
      params: Promise.resolve({ path: ['mediators'] })
    })
    assert.equal(blocked.status, 400)

    await db.sqlRun('update orders set status = ? where id = ?', ['completed', orderId])
    const removed = await route.DELETE(browserRequest('mediators', { method: 'DELETE', token }), {
      params: Promise.resolve({ path: ['mediators'] })
    })
    assert.equal(removed.status, 200)
    assert.equal(await service.myMediatorProfile(mediatorUser), null)
    const directory = await service.listMediators()
    assert.equal(directory.some(row => row.username === 'profile_med'), false)

    const unsignedDelete = await route.DELETE(browserRequest('mediators', { method: 'DELETE' }), {
      params: Promise.resolve({ path: ['mediators'] })
    })
    assert.equal(unsignedDelete.status, 401)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('escrow multisig address is validated and payment checks target it', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const service = await import('../src/lib/bazaar/service.ts')
    await db.bazaarStore()

    const buyer = await insertTestUser(db, { id: 'usr_escrow_buyer001', username: 'escrow_buyer' })
    const seller = await insertTestUser(db, { id: 'usr_escrow_seller01', username: 'escrow_seller' })
    const mediator = await insertTestUser(db, { id: 'usr_escrow_med00001', username: 'escrow_med' })
    const stranger = await insertTestUser(db, { id: 'usr_escrow_other001', username: 'escrow_other' })
    await db.sqlRun(
      'insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages, active) values (?, ?, ?, ?, ?, ?, ?, 1)',
      ['med_escrow000001', mediator.id, 'Escrow Desk', 'Fixture mediator for multisig deposit checks.', '1%', 'Remote', 'English']
    )
    const listingId = await service.createListing(seller, {
      title: 'Multisig escrow pouch',
      summary: 'Physical pouch sold with escrow.',
      description: 'A fixture listing used to confirm escrow deposits wait for the shared multisig address.',
      category: 'products',
      deliveryType: 'physical',
      priceXmr: '0.27',
      xmrAddress: seller.xmr_address,
      paymentDirect: false,
      paymentEscrow: true
    })
    const orderId = await service.createOrder(buyer, { listingId, paymentMode: 'escrow', mediatorId: 'med_escrow000001' })
    const pending = await service.getOrder(buyer, orderId)
    assert.equal(pending?.awaitingMultisig, true)
    assert.equal(pending?.payAddress, '')
    assert.equal(pending?.qr, '')
    assert.equal(pending?.uri, '')
    assert.notEqual(pending?.payAddress, TEST_XMR_ADDRESS)

    const orderRow = await db.sqlGet<{ id: string; payment_mode: string; pay_address: string }>(
      'select id, payment_mode, pay_address from orders where id = ?',
      [orderId]
    )
    assert.ok(orderRow)
    await assert.rejects(() => service.depositAddressForOrder(orderRow), /multisig address/)
    await assert.rejects(() => service.verifyOrderPayment(buyer, orderId, 'a'.repeat(64), 'b'.repeat(64)), /multisig address/)

    await assert.rejects(() => service.updateEscrow(buyer, orderId, { multisigAddress: 'not-an-address' }), /mainnet Monero/)
    await assert.rejects(
      () =>
        service.updateEscrow(buyer, orderId, {
          multisigAddress: 'abandon ability able about above absent absorb abstract absurd abuse access accident'
        }),
      /seed phrase or private key|mainnet Monero/
    )
    await assert.rejects(() => service.updateEscrow(stranger, orderId, { multisigAddress: TEST_MULTISIG_ADDRESS }), /cannot view this order|cannot update/)

    await service.updateEscrow(mediator, orderId, { multisigAddress: TEST_MULTISIG_ADDRESS })
    const ready = await service.getOrder(buyer, orderId)
    assert.equal(ready?.awaitingMultisig, false)
    assert.equal(ready?.payAddress, TEST_MULTISIG_ADDRESS)
    assert.equal(ready?.multisigAddress, TEST_MULTISIG_ADDRESS)
    assert.equal(ready?.uri.startsWith(`monero:${TEST_MULTISIG_ADDRESS}?`), true)
    assert.match(ready?.qr ?? '', /^<svg /)

    const saved = await db.sqlGet<{ pay_address: string }>('select pay_address from orders where id = ?', [orderId])
    assert.equal(saved?.pay_address, TEST_MULTISIG_ADDRESS)
    const escrow = await db.sqlGet<{ multisig_address: string }>('select multisig_address from escrow where order_id = ?', [orderId])
    assert.equal(escrow?.multisig_address, TEST_MULTISIG_ADDRESS)

    await db.sqlRun('update orders set pay_address = ? where id = ?', ['not-a-valid-monero-address', orderId])
    const targeted = await db.sqlGet<{ id: string; payment_mode: string; pay_address: string }>(
      'select id, payment_mode, pay_address from orders where id = ?',
      [orderId]
    )
    assert.ok(targeted)
    assert.equal(await service.depositAddressForOrder(targeted), TEST_MULTISIG_ADDRESS)
    const checked = await service.verifyOrderPayment(buyer, orderId, 'short', 'not-a-proof')
    assert.equal(checked.paid, false)
    assert.match(checked.reason, /txid must be 64 hex/)
    const source = await import('node:fs').then(fs => fs.readFileSync(new URL('../src/lib/bazaar/service.ts', import.meta.url), 'utf8'))
    assert.match(source, /const address = await depositAddressForOrder\(order\)/)
    assert.match(source, /verifyOnChain\(\{[\s\S]*address,/)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})
