import assert from 'node:assert/strict'
import test from 'node:test'
import { mergeQuoteResponses } from '../src/lib/affiliate.ts'
import { resolveQuoteError, translateError, isTradingHaltedError } from '../src/lib/errors.ts'
import {
  haltedNotices,
  haltedTradingMessage,
  normalizeQuoteResponse,
  quoteFailureMessage
} from '../src/lib/halted-quote.ts'

const MAYA_HALT = {
  providerErrors: [{ provider: 'MAYACHAIN', error: "failed to simulate swap: trading is halted, can't process swap" }]
}

const THOR_ROUTE = {
  routes: [{ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1', providers: ['THORCHAIN'] }],
  providerErrors: []
}

test('a Maya halt is rewritten to a plain notice', () => {
  const normalized = normalizeQuoteResponse(404, MAYA_HALT)
  assert.equal(normalized.status, 200)
  const body = normalized.body as { routes: unknown[]; providerErrors: { message: string }[]; error: string }
  assert.deepEqual(body.routes, [])
  assert.equal(body.providerErrors[0]?.message, 'Maya Protocol is temporarily halted')
  assert.match(body.error, /Maya Protocol has temporarily paused trading/)
  assert.equal(JSON.stringify(body).includes('failed to simulate'), false)
  assert.equal(JSON.stringify(body).includes("can't process swap"), false)
})

test('a working THOR quote is kept when Maya is halted', () => {
  const merged = mergeQuoteResponses([
    { status: 200, text: JSON.stringify(THOR_ROUTE) },
    { status: 404, text: JSON.stringify(MAYA_HALT) }
  ])
  assert.equal(merged.status, 200)
  const body = merged.body as { routes: { providers: string[] }[]; providerErrors: { provider?: string; message: string }[] }
  assert.equal(body.routes.length, 1)
  assert.deepEqual(body.routes[0]?.providers, ['THORCHAIN'])
  assert.equal(body.providerErrors[0]?.message, 'Maya Protocol is temporarily halted')
  assert.deepEqual(haltedNotices(body.providerErrors), ['Maya Protocol is temporarily halted'])
  assert.equal(JSON.stringify(body).includes('quote failed (404)'), false)
  assert.equal(JSON.stringify(body).includes('trading is halted'), false)
})

test('when every selected protocol is halted the message stays plain', () => {
  const merged = mergeQuoteResponses([
    { status: 404, text: JSON.stringify({ providerErrors: [{ provider: 'THORCHAIN', error: 'trading is halted' }] }) },
    { status: 404, text: JSON.stringify(MAYA_HALT) }
  ])
  const body = merged.body as { routes: unknown[]; error: string }
  assert.deepEqual(body.routes, [])
  assert.equal(body.error, haltedTradingMessage(['THORCHAIN', 'MAYACHAIN']))
  assert.match(body.error, /temporarily paused trading/)
})

test('a halt does not hide a different THORChain quote failure', () => {
  const message = quoteFailureMessage({
    providerErrors: [
      { provider: 'MAYACHAIN', error: "failed to simulate swap: trading is halted, can't process swap" },
      { provider: 'THORCHAIN', error: 'amount less than dust threshold' }
    ]
  })
  assert.equal(message, 'amount less than dust threshold')
})

test('quote errors shown in the form are human-readable', () => {
  assert.equal(isTradingHaltedError("failed to simulate swap: trading is halted, can't process swap"), true)
  assert.equal(translateError("failed to simulate swap: trading is halted, can't process swap").includes('failed to simulate'), false)
  const resolved = resolveQuoteError({
    cause: { errorData: MAYA_HALT }
  })
  assert.match(resolved.message, /Maya Protocol has temporarily paused trading/)
  assert.equal(resolved.message.includes('failed to simulate'), false)
})
