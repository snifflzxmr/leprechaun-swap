import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { isFreshEventTs, twelveDecimal, makeOrderAmount, paymentBundle } from '../src/lib/bazaar/xmrpay.ts'
import { isValidMoneroAddress } from '../src/lib/monero-address.ts'
import { readFileSync, unlinkSync } from 'node:fs'

const require = createRequire(import.meta.url)
const { signPayload, verifySignature } = require('xmr-pay/webhook') as {
  signPayload: (body: string, secret: string) => string
  verifySignature: (body: string, secret: string, header: string) => boolean
}

test('order amounts keep a 12-decimal nonce', () => {
  const amount = makeOrderAmount('0.05')
  assert.match(amount, /^0\.05\d{10}$/)
  assert.equal(twelveDecimal('0.05'), '0.050000000000')
})

test('checkout URI and QR stay on this origin', () => {
  const address = '44i9hHHPSzLKmHvFPbbgF1YQ7SKkQTkmFDV54FeAa2G5VBcR7gBRmUhE7ypnxJDFC5eJUx9h78jQLV8RH88dC2o3JCgG7Sw'
  const bundle = paymentBundle(address, '0.050000000123', 'ord_test')
  assert.equal(bundle.uri.startsWith(`monero:${address}?`), true)
  assert.match(bundle.uri, /tx_amount=0\.050000000123/)
  assert.match(bundle.uri, /tx_description=ord_test/)
  assert.match(bundle.qr, /^<svg /)
  assert.match(bundle.qr, /fill="#102018"/)
  assert.equal(bundle.qr.includes('api.qrserver'), false)
  assert.equal(bundle.qr.includes('<image'), false)
})

test('fixture monero address passes the site checksum check', () => {
  const address = '44i9hHHPSzLKmHvFPbbgF1YQ7SKkQTkmFDV54FeAa2G5VBcR7gBRmUhE7ypnxJDFC5eJUx9h78jQLV8RH88dC2o3JCgG7Sw'
  assert.equal(isValidMoneroAddress(address), true)
})

test('bazaar store stays on sqlite until a postgres url is set', async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  const dbPath = `/tmp/bazaar-store-${process.pid}.sqlite`
  delete process.env.DATABASE_URL
  delete process.env.POSTGRES_URL
  process.env.BAZAAR_DB_PATH = dbPath
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      unlinkSync(`${dbPath}${suffix}`)
    } catch {
      // Fresh file for this process.
    }
  }
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const source = readFileSync(new URL('../src/lib/bazaar/db.ts', import.meta.url), 'utf8')
    assert.equal(source.includes('new Proxy'), false)
    assert.match(source, /export function getDb\(/)
    assert.equal(/^\s*(?:const|let|var)\s+\w+\s*=\s*neon\(/m.test(source), false)
    assert.equal(db.bazaarStoreKind(), 'sqlite')
    assert.equal(db.getDb(), null)
    assert.equal(db.BAZAAR_SCHEMA.every(statement => statement.includes('create table if not exists')), true)
    for (const table of ['users', 'sessions', 'listings', 'orders', 'messages', 'escrow', 'bids', 'reviews', 'webhook_logs', 'app_kv', 'bazaar_categories', 'pgp_challenges', 'direct_messages', 'bazaar_chat_messages']) {
      assert.equal(db.BAZAAR_SCHEMA.some(statement => statement.includes(`create table if not exists ${table}`)), true)
    }
    const store = await db.bazaarStore()
    assert.equal(store.kind, 'sqlite')
    const users = await db.sqlGet<{ n: number }>('select count(*) as n from users')
    const listings = await db.sqlGet<{ n: number }>('select count(*) as n from listings')
    const categories = await db.sqlGet<{ n: number }>('select count(*) as n from bazaar_categories where is_default = 1')
    assert.equal(Number(users?.n), 0)
    assert.equal(Number(listings?.n), 0)
    assert.equal(Number(categories?.n), 6)
    const dbCleanup = readFileSync(new URL('../src/lib/bazaar/db.ts', import.meta.url), 'utf8')
    assert.equal(dbCleanup.includes('seedIfEmpty'), false)
    assert.match(dbCleanup, /purgeSeededDemoData/)
    const imageColumns = await db.sqlAll<{ name: string }>('pragma table_info(listings)')
    assert.equal(imageColumns.some(column => column.name === 'image_data'), true)
    assert.equal(imageColumns.some(column => column.name === 'images_json'), true)
    const escrowColumns = await db.sqlAll<{ name: string }>('pragma table_info(escrow)')
    assert.equal(escrowColumns.some(column => column.name === 'multisig_address'), true)
    const dbSource = readFileSync(new URL('../src/lib/bazaar/db.ts', import.meta.url), 'utf8')
    assert.match(dbSource, /alter table listings add column if not exists images_json text/)
    assert.match(dbSource, /alter table escrow add column if not exists multisig_address text/)
    assert.match(dbSource, /alter table orders add column if not exists shipping_note text/)
    assert.match(dbSource, /alter table users add column if not exists avatar_url text/)
    const userColumns = await db.sqlAll<{ name: string }>('pragma table_info(users)')
    assert.equal(userColumns.some(column => column.name === 'avatar_url'), true)
    const orderColumns = await db.sqlAll<{ name: string }>('pragma table_info(orders)')
    assert.equal(orderColumns.some(column => column.name === 'shipping_note'), true)
    assert.match(dbSource, /ensureSnifflzMediator/)
    process.env.POSTGRES_URL = 'postgresql://bazaar:bazaar@127.0.0.1/bazaar'
    assert.equal(db.bazaarStoreKind(), 'postgres')
    process.env.DATABASE_URL = 'postgresql://bazaar:bazaar@127.0.0.1/bazaar'
    assert.equal(db.bazaarStoreKind(), 'postgres')
    assert.notEqual(db.getDb(), null)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('rpc fallback keeps the Leprechaun node first and labels a clearnet answer', async () => {
  const previousNode = process.env.MONERO_NODE_URL
  const previousFallback = process.env.MONERO_FALLBACK_NODES
  const previousFetch = globalThis.fetch
  const rpcCache = globalThis as unknown as { bazaarNodeStatus?: unknown; bazaarRpcNodes?: unknown }
  delete process.env.MONERO_NODE_URL
  delete process.env.MONERO_FALLBACK_NODES
  try {
    const bridge = await import('../src/lib/bazaar/node-bridge.ts')
    assert.deepEqual(bridge.fallbackNodes(), [
      'https://xmr-node.cakewallet.com:18081',
      'https://nodes.hashvault.pro:18081',
      'https://node.sethforprivacy.com:443',
      'https://node.monerodevs.org:18089'
    ])
    assert.equal(bridge.rpcLabel('leprechaun'), 'Leprechaun Monero Node')
    assert.equal(bridge.rpcLabel('fallback'), 'Mainnet RPC (clearnet fallback)')
    process.env.MONERO_FALLBACK_NODES = 'https://example.test:18081, https://example.test:18081/'
    assert.deepEqual(bridge.fallbackNodes(), ['https://example.test:18081'])
    const source = readFileSync(new URL('../src/lib/bazaar/node-bridge.ts', import.meta.url), 'utf8')
    assert.match(source, /MONERO_NODE_ONION/)
    assert.equal(source.includes('t26mm'), false)

    process.env.MONERO_NODE_URL = 'https://primary.test'
    process.env.MONERO_FALLBACK_NODES = 'https://dead.test,https://fallback.test'
    delete rpcCache.bazaarNodeStatus
    delete rpcCache.bazaarRpcNodes
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('https://primary.test/')) return new Response('down', { status: 503 })
      if (url.startsWith('https://dead.test/')) return new Response('down', { status: 502 })
      if (url.startsWith('https://fallback.test/get_info')) {
        return Response.json({ status: 'OK', height: 3833337, mainnet: true, restricted: true })
      }
      return new Response('missing', { status: 404 })
    }) as typeof fetch

    const status = await bridge.probeMoneroNode()
    assert.equal(status.online, true)
    assert.equal(status.fallback, true)
    assert.equal(status.rpc, 'Mainnet RPC (clearnet fallback)')
    assert.equal(status.height, 3833337)
    assert.deepEqual(await bridge.verificationNodes(), ['https://fallback.test'])

    delete rpcCache.bazaarNodeStatus
    delete rpcCache.bazaarRpcNodes
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('https://primary.test/get_info')) {
        return Response.json({ status: 'OK', height: 42, mainnet: true, restricted: true })
      }
      if (url.startsWith('https://fallback.test/get_info')) {
        return Response.json({ status: 'OK', height: 42, mainnet: true, restricted: true })
      }
      return new Response('down', { status: 503 })
    }) as typeof fetch
    const primary = await bridge.probeMoneroNode()
    assert.equal(primary.fallback, false)
    assert.equal(primary.rpc, 'configured node')
    assert.equal(primary.height, 42)
    assert.equal((await bridge.verificationNodes())[0], 'https://primary.test')
  } finally {
    globalThis.fetch = previousFetch
    delete rpcCache.bazaarNodeStatus
    delete rpcCache.bazaarRpcNodes
    if (previousNode === undefined) delete process.env.MONERO_NODE_URL
    else process.env.MONERO_NODE_URL = previousNode
    if (previousFallback === undefined) delete process.env.MONERO_FALLBACK_NODES
    else process.env.MONERO_FALLBACK_NODES = previousFallback
  }
})

test('webhook signatures reject tampering and stale timestamps', () => {
  const body = JSON.stringify({ event: 'order.paid', order_id: 'ord_1', event_ts: Date.now() })
  const header = signPayload(body, 'secret')
  assert.equal(verifySignature(body, 'secret', header), true)
  assert.equal(verifySignature(body, 'other', header), false)
  assert.equal(verifySignature(body.replace('ord_1', 'ord_2'), 'secret', header), false)
  assert.equal(isFreshEventTs(Date.now()), true)
  assert.equal(isFreshEventTs(Date.now() - 10 * 60 * 1000), false)
})
