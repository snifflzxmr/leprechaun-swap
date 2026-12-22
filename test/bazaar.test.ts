import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { isFreshEventTs, twelveDecimal, makeOrderAmount, paymentBundle } from '../src/lib/bazaar/xmrpay.ts'
import { isValidMoneroAddress } from '../src/lib/monero-address.ts'
import { readFileSync } from 'node:fs'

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

test('seeded demo addresses pass the site checksum check', () => {
  const seed = readFileSync(new URL('../src/lib/bazaar/seed.ts', import.meta.url), 'utf8')
  const addresses = [...seed.matchAll(/'([1-9A-HJ-NP-Za-km-z]{95})'/g)].map(match => match[1])
  assert.equal(addresses.length, 10)
  for (const address of addresses) assert.equal(isValidMoneroAddress(address), true)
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
