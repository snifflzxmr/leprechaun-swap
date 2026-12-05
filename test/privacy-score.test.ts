import assert from 'node:assert/strict'
import test from 'node:test'
import { percentBelowBest, rankRoutes, routeKind, scoreRoute, type QuoteLike } from '../src/lib/privacy-score.ts'

function route(partial: Partial<QuoteLike> & Pick<QuoteLike, 'sellAsset' | 'buyAsset' | 'expectedBuyAmount'>): QuoteLike {
  return { providers: ['THORCHAIN'], memo: '=:ETH.ETH:dest', ...partial }
}

const ids = (quote: QuoteLike) => scoreRoute(quote).factors.map(factor => factor.id)

test('a public memo swap scores as a weak route and names the memo', () => {
  const score = scoreRoute(
    route({
      sellAsset: 'BTC.BTC',
      buyAsset: 'ETH.ETH',
      expectedBuyAmount: '1.5',
      legs: [
        { sellAsset: 'BTC.BTC', buyAsset: 'THOR.RUNE' },
        { sellAsset: 'THOR.RUNE', buyAsset: 'ETH.ETH' }
      ]
    })
  )
  assert.equal(score.clovers, 2)
  assert.equal(score.grade, 'D')
  assert.equal(score.hops, 2)
  assert.deepEqual(ids(route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1' })), ['bothPublic', 'oneProtocol', 'memo'])
})

test('streaming on a public chain costs a clover', () => {
  const score = scoreRoute(
    route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1', providers: ['THORCHAIN_STREAMING'] })
  )
  assert.equal(score.clovers, 1)
  assert.equal(score.grade, 'F')
  assert.ok(score.factors.some(factor => factor.id === 'streaming'))
  assert.equal(routeKind(['THORCHAIN_STREAMING']), 'streamed')
})

test('a memoless public swap scores higher than one with a memo', () => {
  const score = scoreRoute(route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1', memo: undefined }))
  assert.equal(score.clovers, 4)
  assert.equal(score.grade, 'B')
  assert.ok(score.factors.some(factor => factor.id === 'memoless'))
  assert.equal(score.factors.some(factor => factor.id === 'memo'), false)
})

test('a private provider is scored above a plain memo swap and the explanation stays honest', () => {
  const score = scoreRoute(
    route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1', providers: ['HOUDINI'], meta: { houdini: { swapName: 'private' } } })
  )
  assert.equal(score.clovers, 3)
  assert.ok(score.factors.some(factor => factor.id === 'privateProvider'))
  assert.equal(routeKind(['HOUDINI']), 'private')
})

test('an XMR leg outranks a public route and is not treated as three extra hops', () => {
  const score = scoreRoute(
    route({
      sellAsset: 'BTC.BTC',
      buyAsset: 'ETH.ETH',
      expectedBuyAmount: '1.1',
      legs: [
        { sellAsset: 'BTC.BTC', buyAsset: 'XMR.XMR' },
        { sellAsset: 'XMR.XMR', buyAsset: 'THOR.RUNE' },
        { sellAsset: 'THOR.RUNE', buyAsset: 'ETH.ETH' }
      ]
    })
  )
  assert.equal(score.clovers, 5)
  assert.equal(score.grade, 'A')
  assert.equal(score.hops, 3)
  assert.ok(score.factors.some(factor => factor.id === 'xmr'))
  assert.equal(score.factors.some(factor => factor.id === 'extraHops'), false)
})

test('plain Zcash is not scored as shielded', () => {
  const score = scoreRoute(route({ sellAsset: 'BTC.BTC', buyAsset: 'ZEC.ZEC', expectedBuyAmount: '1', memo: '=:ZEC.ZEC:t1abc' }))
  assert.ok(score.factors.some(factor => factor.id === 'zecTransparent'))
  assert.equal(score.factors.some(factor => factor.id === 'zecShielded'), false)
  assert.equal(score.clovers, 2)
})

test('a shielded Zcash asset gets the privacy-coin bonus', () => {
  const score = scoreRoute(route({ sellAsset: 'BTC.BTC', buyAsset: 'ZEC.ZEC-SHIELDED', expectedBuyAmount: '1', memo: '=:ZEC.ZEC-SHIELDED:dest' }))
  assert.ok(score.factors.some(factor => factor.id === 'zecShielded'))
  assert.equal(score.clovers, 5)
})

test('two protocol families lower the score', () => {
  const score = scoreRoute(route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1', providers: ['THORCHAIN', 'MAYACHAIN'] }))
  assert.equal(score.protocols, 2)
  assert.equal(score.clovers, 1)
  assert.deepEqual(
    score.factors.find(factor => factor.id === 'manyProtocols'),
    { id: 'manyProtocols', count: 2 }
  )
  assert.equal(routeKind(['THORCHAIN', 'MAYACHAIN']), 'multi')
})

test('three public hops are called out', () => {
  const score = scoreRoute(
    route({
      sellAsset: 'BTC.BTC',
      buyAsset: 'ETH.ETH',
      expectedBuyAmount: '1',
      memo: undefined,
      legs: [
        { sellAsset: 'BTC.BTC', buyAsset: 'LTC.LTC' },
        { sellAsset: 'LTC.LTC', buyAsset: 'BCH.BCH' },
        { sellAsset: 'BCH.BCH', buyAsset: 'ETH.ETH' }
      ]
    })
  )
  assert.deepEqual(
    score.factors.find(factor => factor.id === 'extraHops'),
    { id: 'extraHops', count: 3 }
  )
})

test('a destination buried in a memo is not mistaken for Monero', () => {
  const score = scoreRoute(route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1', memo: '=:ETH.ETH:bc1xmrnotanasset' }))
  assert.equal(score.factors.some(factor => factor.id === 'xmr'), false)
})

test('the score never leaves 1 to 5', () => {
  const high = scoreRoute({ sellAsset: 'XMR.XMR', buyAsset: 'XMR.XMR', expectedBuyAmount: '1', providers: ['HOUDINI'], memo: undefined })
  const low = scoreRoute({
    sellAsset: 'BTC.BTC',
    buyAsset: 'ETH.ETH',
    expectedBuyAmount: '1',
    providers: ['THORCHAIN_STREAMING', 'MAYACHAIN'],
    memo: '=:ETH.ETH:dest',
    legs: [
      { sellAsset: 'BTC.BTC', buyAsset: 'LTC.LTC' },
      { sellAsset: 'LTC.LTC', buyAsset: 'BCH.BCH' },
      { sellAsset: 'BCH.BCH', buyAsset: 'ETH.ETH' }
    ]
  })
  assert.equal(high.clovers, 5)
  assert.equal(low.clovers, 1)
})

test('Stealth prefers an XMR route even when it pays less, and the best rate stays available', () => {
  const routes = [
    route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1.5', providers: ['THORCHAIN'] }),
    route({
      sellAsset: 'BTC.BTC',
      buyAsset: 'ETH.ETH',
      expectedBuyAmount: '1.1',
      providers: ['THORCHAIN'],
      legs: [
        { sellAsset: 'BTC.BTC', buyAsset: 'XMR.XMR' },
        { sellAsset: 'XMR.XMR', buyAsset: 'ETH.ETH' }
      ]
    })
  ]
  const rate = rankRoutes(routes, { mode: 'rate' })
  const stealth = rankRoutes(routes, { mode: 'stealth' })
  assert.equal(rate.selected?.route.expectedBuyAmount, '1.5')
  assert.equal(rate.bestRate?.route.expectedBuyAmount, '1.5')
  assert.equal(stealth.selected?.route.expectedBuyAmount, '1.1')
  assert.equal(stealth.selected?.privacy.factors.some(factor => factor.id === 'xmr'), true)
  assert.equal(stealth.bestRate?.route.expectedBuyAmount, '1.5')
  assert.equal(percentBelowBest('1.1', '1.5'), 26.7)
  assert.equal(percentBelowBest('1.5', '1.5'), 0)
})

test('an equal output prefers the more private route without Stealth', () => {
  const routes = [
    route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1', memo: '=:ETH.ETH:dest' }),
    route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1', memo: undefined })
  ]
  const ranked = rankRoutes(routes, { mode: 'rate' })
  assert.equal(ranked.selected?.privacy.clovers, 4)
})

test('a native preference only applies in rate mode', () => {
  const routes = [
    route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '2', providers: ['MAYACHAIN'], memo: undefined }),
    route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1', providers: ['THORCHAIN_STREAMING'] }),
    route({
      sellAsset: 'BTC.BTC',
      buyAsset: 'ETH.ETH',
      expectedBuyAmount: '0.5',
      providers: ['THORCHAIN'],
      legs: [
        { sellAsset: 'BTC.BTC', buyAsset: 'XMR.XMR' },
        { sellAsset: 'XMR.XMR', buyAsset: 'ETH.ETH' }
      ]
    })
  ]
  assert.equal(rankRoutes(routes, { mode: 'rate', preferNative: true }).selected?.route.providers?.[0], 'THORCHAIN_STREAMING')
  assert.equal(rankRoutes(routes, { mode: 'stealth', preferNative: true }).selected?.route.expectedBuyAmount, '0.5')
})

test('no routes produce no selection', () => {
  const ranked = rankRoutes([], { mode: 'stealth' })
  assert.equal(ranked.selected, undefined)
  assert.equal(ranked.bestRate, undefined)
  assert.deepEqual(ranked.ordered, [])
})

test('Maya is its own route kind and not a second native family by itself', () => {
  assert.equal(routeKind(['MAYACHAIN']), 'maya')
  assert.equal(routeKind(['MAYACHAIN_STREAMING']), 'streamed')
  assert.equal(scoreRoute(route({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH', expectedBuyAmount: '1', providers: ['MAYACHAIN'] })).protocols, 1)
})
