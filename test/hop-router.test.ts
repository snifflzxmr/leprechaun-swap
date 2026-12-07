import assert from 'node:assert/strict'
import test from 'node:test'
import { bufferedBridgeAmount, chainRoute, directRoute, pickBestRoute, type LegQuote } from '../src/lib/hop/router.ts'

const thor: LegQuote = { venue: 'THORCHAIN', from: 'RUNE', to: 'LTC', amountIn: 4, amountOut: 0.045, etaSeconds: 600, float: false }
const partner: LegQuote = { venue: 'WIZARDSWAP', from: 'LTC', to: 'FIRO', amountIn: 0.043, amountOut: 2.6, etaSeconds: 1200, float: true }

test('the bridge amount keeps slippage and a float cushion', () => {
  const send = bufferedBridgeAmount(0.045, 100, 0.03)
  assert.ok(Math.abs(send - 0.045 * 0.99 * 0.97) < 1e-12)
  assert.equal(bufferedBridgeAmount(0, 10), 0)
})

test('a chain route quotes the partner output and warns that leg 2 floats', () => {
  const route = chainRoute(thor, partner)
  assert.equal(route?.kind, 'chain')
  assert.equal(route?.expectedOut, 2.6)
  assert.ok(route && route.minOut < route.expectedOut)
  assert.equal(route?.float, true)
  assert.equal(route?.etaSeconds, 1800)
  assert.equal(chainRoute({ ...thor, venue: 'WIZARDSWAP' }, partner), null)
  assert.equal(chainRoute(thor, { ...partner, from: 'BTC' }), null)
})

test('the best route is the highest expected output', () => {
  const direct = directRoute({ venue: 'THORCHAIN', from: 'BTC', to: 'ETH', amountIn: 1, amountOut: 20, etaSeconds: 600, float: false }, 'direct')
  const chained = chainRoute(thor, partner)
  const solo = directRoute({ venue: 'WIZARDSWAP', from: 'LTC', to: 'XMR', amountIn: 1, amountOut: 0.1, etaSeconds: 900, float: true }, 'partner')
  assert.equal(pickBestRoute([chained, direct, solo])?.expectedOut, 20)
  assert.equal(pickBestRoute([chained, solo])?.kind, 'chain')
  assert.equal(pickBestRoute([null, undefined]), null)
})
