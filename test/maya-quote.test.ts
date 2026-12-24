import assert from 'node:assert/strict'
import test from 'node:test'
import {
  injectMayaAdaToken,
  isMayaBtcInbound,
  MAYA_BTC_MEMO_LIMIT,
  mayaMemoTooLong,
  memoByteLength,
  sanitizeMayaQuoteBody
} from '../src/lib/maya-quote.ts'

test('Maya BTC inbound memos are capped at 80 bytes', () => {
  assert.equal(MAYA_BTC_MEMO_LIMIT, 80)
  assert.equal(isMayaBtcInbound('BTC.BTC', ['MAYACHAIN']), true)
  assert.equal(isMayaBtcInbound('ETH.ETH', ['MAYACHAIN']), false)
  const short = '=:c:maya10sy79jhw9hw9sqwdgu0k4mw4qawzl7czewzs47'
  assert.equal(memoByteLength(short) <= 80, true)
  const long = '=:c:maya1zwwz0p6mv772k9ex8vgajge7xzad2zkyv7pafx:60687873550800/1/0:maya13wd2du7vthfgc3k6des7uan0lp4gffj9p9nz50:5'
  assert.equal(memoByteLength(long) > 80, true)
  assert.equal(mayaMemoTooLong(`generated memo too long for source chain: ${long} (112/80)`), true)
})

test('Maya BTC quote bodies drop refund and address affiliates', () => {
  const sanitized = sanitizeMayaQuoteBody({
    sellAsset: 'BTC.BTC',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '0.01',
    providers: ['MAYACHAIN'],
    refundAddress: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
    affiliate: 'maya13wd2du7vthfgc3k6des7uan0lp4gffj9p9nz50',
    affiliateFee: 5,
    streamingInterval: 1,
    streamingQuantity: 0
  }) as Record<string, unknown>
  assert.equal(sanitized.refundAddress, undefined)
  assert.equal(sanitized.affiliate, undefined)
  assert.equal(sanitized.streamingInterval, 0)
})

test('Maya token lists gain ADA.ADA when the aggregator omits it', () => {
  const injected = injectMayaAdaToken(JSON.stringify({ tokens: [{ identifier: 'BTC.BTC' }] }), 'MAYACHAIN')
  assert.ok(injected)
  const parsed = JSON.parse(injected!) as { tokens: { identifier: string }[] }
  assert.equal(parsed.tokens.some(token => token.identifier === 'ADA.ADA'), true)
  assert.equal(injectMayaAdaToken(JSON.stringify({ tokens: [{ identifier: 'ADA.ADA' }] }), 'MAYACHAIN'), null)
  assert.equal(injectMayaAdaToken(JSON.stringify({ tokens: [] }), 'THORCHAIN'), null)
})
