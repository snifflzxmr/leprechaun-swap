import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, unlinkSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { signPayload } = require('xmr-pay/webhook') as {
  signPayload: (body: string, secret: string) => string
}

const dbPath = `/tmp/bazaar-security-${process.pid}.sqlite`

function resetDbFiles() {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      unlinkSync(`${dbPath}${suffix}`)
    } catch {
      // Fresh file for this process.
    }
  }
}

test('bazaar route never fetches a request-derived webhook url', { concurrency: false }, () => {
  const route = readFileSync(new URL('../src/app/api/bazaar/[...path]/route.ts', import.meta.url), 'utf8')
  const service = readFileSync(new URL('../src/lib/bazaar/service.ts', import.meta.url), 'utf8')
  const bridge = readFileSync(new URL('../src/lib/bazaar/node-bridge.ts', import.meta.url), 'utf8')
  assert.equal(route.includes('fetch('), false)
  assert.equal(route.includes('.origin'), false)
  assert.equal(service.includes('fetch('), false)
  assert.equal(route.includes('dangerouslySetInnerHTML'), false)
  const orderUi = readFileSync(new URL('../src/components/bazaar/order.tsx', import.meta.url), 'utf8')
  assert.equal(orderUi.includes('dangerouslySetInnerHTML'), false)
  assert.match(route, /handleXmrpayWebhook/)
  assert.match(route, /dryRun: true/)
  assert.match(route, /storage: bazaarStoreKind\(\)/)
  assert.match(route, /sign in required/)
  assert.match(route, /export async function DELETE/)
  assert.match(route, /assertBrowserWrite/)
  assert.match(bridge, /fetch\(`\$\{base\.replace/)
  assert.equal(bridge.includes('request.url'), false)
})

test('session cookies and password checks stay hardened', { concurrency: false }, async () => {
  const auth = await import('../src/lib/bazaar/auth.ts')
  const hash = auth.hashPassword('correct-horse')
  assert.equal(hash.startsWith('scrypt$'), true)
  assert.equal(auth.verifyPassword('correct-horse', hash), true)
  assert.equal(auth.verifyPassword('wrong-password', hash), false)
  assert.equal(auth.verifyPassword('short', hash), false)
  const cookie = auth.sessionCookie('a'.repeat(43))
  assert.match(cookie, /HttpOnly/)
  assert.match(cookie, /SameSite=Lax/)
  assert.equal(cookie.includes('password'), false)
  assert.equal(auth.verifyPasswordOrDummy('correct-horse', undefined), false)
  assert.equal(auth.verifyPasswordOrDummy('correct-horse', hash), true)
  const user = auth.publicUser({
    id: 'usr_1',
    username: 'buyer',
    pgp_public_key: null,
    pgp_fingerprint: null,
    xmr_address: null,
    bio: '',
    bonded: 0,
    bond_xmr: '0',
    completed_trades: 0
  })
  assert.equal('password_hash' in user, false)
  assert.equal('passwordHash' in user, false)
  assert.equal(user.isAdmin, false)
})

test('agent urls cannot target metadata or private hosts', { concurrency: false }, async () => {
  const previous = process.env.NODE_ENV
  const service = await import('../src/lib/bazaar/service.ts')
  try {
    process.env.NODE_ENV = 'production'
    await assert.rejects(() => service.assertAgentUrl('http://example.com/agent'), /https/)
    await assert.rejects(() => service.assertAgentUrl('https://169.254.169.254/latest'), /not allowed/)
    await assert.rejects(() => service.assertAgentUrl('https://127.0.0.1:8788'), /not allowed/)
    await assert.rejects(() => service.assertAgentUrl('https://user:pass@example.com'), /credentials/)
    process.env.NODE_ENV = 'development'
    const local = await service.assertAgentUrl('http://127.0.0.1:8788')
    assert.equal(local.hostname, '127.0.0.1')
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previous
  }
})

test('order reads are limited to participants and webhook tests stay dry-run', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  delete process.env.DATABASE_URL
  delete process.env.POSTGRES_URL
  process.env.BAZAAR_DB_PATH = dbPath
  resetDbFiles()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const service = await import('../src/lib/bazaar/service.ts')
    const webhook = await import('../src/lib/bazaar/webhook.ts')
    const { insertTestUser } = await import('./bazaar-fixtures.ts')
    await db.bazaarStore()

    const buyer = await insertTestUser(db, { id: 'usr_fixture_buyer', username: 'fixture_buyer' })
    const seller = await insertTestUser(db, { id: 'usr_fixture_seller', username: 'fixture_seller' })
    const stranger = await insertTestUser(db, { id: 'usr_fixture_stranger', username: 'fixture_other' })
    const mediator = await insertTestUser(db, { id: 'usr_fixture_mediator', username: 'fixture_mediator' })
    await db.sqlRun(
      'insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages) values (?, ?, ?, ?, ?, ?, ?)',
      ['med_fixture01', mediator.id, 'Fixture Desk', 'Test mediator for escrow checks.', '1%', 'Remote', 'English']
    )
    const escrowListingId = await service.createListing(seller, {
      title: 'Escrow fixture pouch',
      summary: 'Physical pouch sold with escrow.',
      description: 'A fixture listing used to confirm a mediator cannot buy the listing they would mediate.',
      category: 'products',
      deliveryType: 'physical',
      priceXmr: '0.42',
      xmrAddress: seller.xmr_address,
      paymentDirect: true,
      paymentEscrow: true
    })
    const listingId = await service.createListing(seller, {
      title: 'Fixture field guide',
      summary: 'Instant download after payment verifies.',
      description: 'A fixture digital listing used to confirm order visibility and webhook dry-run behavior.',
      category: 'digital',
      deliveryType: 'digital_instant',
      priceXmr: '0.08',
      xmrAddress: seller.xmr_address,
      paymentDirect: true,
      paymentEscrow: false,
      digitalContent: 'Fixture guide unlocked after payment verification.'
    })

    await assert.rejects(
      () => service.createOrder(mediator, { listingId: escrowListingId, paymentMode: 'escrow', mediatorId: 'med_fixture01' }),
      /mediator who is not the buyer or the seller/
    )

    const orderId = await service.createOrder(buyer, { listingId, paymentMode: 'direct' })
    const visible = await service.getOrder(buyer, orderId)
    assert.equal(visible?.id, orderId)
    await assert.rejects(() => service.getOrder(stranger, orderId), /cannot view this order/)
    await assert.rejects(() => service.setListingStatus(stranger, listingId, 'paused'), /Only the seller/)
    await service.setListingStatus(seller, listingId, 'paused')
    assert.equal(await service.getListing(listingId), null)
    await service.setListingStatus(seller, listingId, 'active')

    const settings = await service.getSellerPay(seller.id)
    assert.ok(settings.webhook_secret)
    assert.equal(settings.webhook_secret?.startsWith('demo-webhook-'), false)

    const payload = JSON.stringify({
      event: 'order.paid',
      order_id: orderId,
      txid: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      confirmations: 1,
      event_ts: Date.now()
    })
    const rejected = await webhook.handleXmrpayWebhook(payload, signPayload(payload, 'wrong-secret'))
    assert.equal(rejected.status, 401)
    assert.equal(rejected.body.error, 'bad signature')
    const missing = await webhook.handleXmrpayWebhook(payload, null)
    assert.equal(missing.status, 401)

    const savedSecret = settings.webhook_secret
    await db.sqlRun('update seller_pay set webhook_secret = ? where user_id = ?', [null, seller.id])
    const unconfigured = await webhook.handleXmrpayWebhook(payload, signPayload(payload, savedSecret || 'missing'))
    assert.equal(unconfigured.status, 401)
    assert.equal(unconfigured.body.error, 'webhook secret is not configured')
    await db.sqlRun('update seller_pay set webhook_secret = ? where user_id = ?', [savedSecret, seller.id])

    const dry = await webhook.handleXmrpayWebhook(payload, signPayload(payload, settings.webhook_secret || ''), { dryRun: true })
    assert.equal(dry.status, 200)
    assert.equal(dry.body.dryRun, true)
    const pending = await db.sqlGet<{ status: string }>('select status from orders where id = ?', [orderId])
    assert.equal(pending?.status, 'pending_payment')

    const unpaid = await webhook.handleXmrpayWebhook(payload, signPayload(payload, settings.webhook_secret || ''))
    assert.equal(unpaid.status, 403)
    const stillPending = await db.sqlGet<{ status: string }>('select status from orders where id = ?', [orderId])
    assert.equal(stillPending?.status, 'pending_payment')

    await db.sqlRun('update seller_pay set mode = ? where user_id = ?', ['watch', seller.id])
    const accepted = await webhook.handleXmrpayWebhook(payload, signPayload(payload, settings.webhook_secret || ''))
    assert.equal(accepted.status, 200)
    const paid = await db.sqlGet<{ status: string }>('select status from orders where id = ?', [orderId])
    assert.equal(paid?.status, 'fulfilled')
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('payment qr rejects unsafe order ids', { concurrency: false }, async () => {
  const { paymentBundle, safeQrSvg, verifyWebhook, signWebhook } = await import('../src/lib/bazaar/xmrpay.ts')
  const address = '44i9hHHPSzLKmHvFPbbgF1YQ7SKkQTkmFDV54FeAa2G5VBcR7gBRmUhE7ypnxJDFC5eJUx9h78jQLV8RH88dC2o3JCgG7Sw'
  assert.throws(() => paymentBundle(address, '0.050000000123', 'ord_<script>'), /QR unavailable/)
  const bundle = paymentBundle(address, '0.050000000123', 'ord_test')
  assert.equal(bundle.qr.includes('<script'), false)
  assert.equal(safeQrSvg(bundle.qr), bundle.qr)
  assert.throws(() => safeQrSvg('<svg ><script>alert(1)</script></svg>'), /QR unavailable/)
  const body = '{"event":"order.paid"}'
  assert.equal(verifyWebhook(body, 'real-secret', signWebhook(body, 'real-secret')), true)
  assert.equal(verifyWebhook(body, 'real-secret', signWebhook(body, 'other-secret')), false)
  assert.equal(verifyWebhook(body, '', signWebhook(body, 'real-secret')), false)
  assert.equal(verifyWebhook(body, 'real-secret', null), false)
})

test('bazaar sources no longer expose demo sign-in or sandbox proofs', () => {
  const files = [
    '../src/app/api/bazaar/[...path]/route.ts',
    '../src/lib/bazaar/service.ts',
    '../src/lib/bazaar/xmrpay.ts',
    '../src/lib/bazaar/db.ts',
    '../src/components/bazaar/login.tsx',
    '../src/components/bazaar/order.tsx',
    '../src/components/bazaar/listing.tsx',
    '../src/components/bazaar/shell.tsx',
    '../src/components/bazaar/api.ts'
  ]
  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    assert.equal(source.includes('auth/demo'), false, file)
    assert.equal(source.includes('SANDBOX-PROOF'), false, file)
    assert.equal(source.includes('sandboxEnabled'), false, file)
    assert.equal(source.includes('demo_seller'), false, file)
    assert.equal(source.includes('bazaar-demo'), false, file)
  }
  const uiAndApi = [
    '../src/app/api/bazaar/[...path]/route.ts',
    '../src/components/bazaar/login.tsx',
    '../src/components/bazaar/order.tsx',
    '../src/components/bazaar/listing.tsx',
    '../src/components/bazaar/shell.tsx',
    '../src/components/bazaar/api.ts'
  ]
  for (const file of uiAndApi) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    assert.equal(/\bsandbox\b/i.test(source), false, file)
    assert.equal(/\bdemo\b/i.test(source), false, file)
  }
})
