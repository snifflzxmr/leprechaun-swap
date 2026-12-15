import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildChainStatus } from '../src/lib/chain-status.ts'
import { marqueeCoins } from '../src/lib/coin-marquee.ts'
import {
  filterListedAssetsJson,
  isDeniedAssetId,
  isDeniedChain,
  isDeniedEntry,
  queryNamesDeniedAsset,
  requestNamesDeniedAsset
} from '../src/lib/denied-assets.ts'
import { buildNetworkHealth } from '../src/lib/network-health.ts'
import { findTimeAsset, swapPath, TIME_ASSETS } from '../src/lib/time-machine/assets.ts'

test('the denylist matches the ZEC chain prefix and not another chain ticker', () => {
  assert.equal(isDeniedAssetId('ZEC.ZEC'), true)
  assert.equal(isDeniedAssetId(' zec.zec '), true)
  assert.equal(isDeniedAssetId('ZEC'), true)
  assert.equal(isDeniedAssetId('ZEC.ZEC-SHIELDED'), true)
  assert.equal(isDeniedAssetId('ZEC/ZEC'), true)
  assert.equal(isDeniedAssetId('ZEC~ZEC'), true)
  assert.equal(isDeniedChain('Zcash'), true)
  assert.equal(isDeniedChain('ZEC'), true)
  assert.equal(isDeniedAssetId('BTC.BTC'), false)
  assert.equal(isDeniedAssetId('ETH.ZEC-0xabc'), false)
  assert.equal(isDeniedAssetId('DASH.DASH'), false)
  assert.equal(isDeniedEntry({ chain: 'ZEC', identifier: 'ZEC.ZEC' }), true)
  assert.equal(isDeniedEntry({ chain: 'ETH', identifier: 'ETH.ETH' }), false)
  assert.equal(isDeniedEntry({ chain: 'ETH', identifier: 'ETH.ZEC-0xabc' }), false)
  assert.equal(isDeniedEntry({ asset: 'ZEC.ZEC' }), true)
  assert.equal(isDeniedEntry({ chain: 'ETH', asset: 'ZEC' }), false)
})

test('a quote or swap that names ZEC is rejected, and a token list drops it', () => {
  assert.equal(requestNamesDeniedAsset({ sellAsset: 'ZEC.ZEC', buyAsset: 'BTC.BTC' }), true)
  assert.equal(requestNamesDeniedAsset({ sellAsset: 'BTC.BTC', buyAsset: 'ETH.ETH' }), false)
  assert.equal(requestNamesDeniedAsset({ route: { sellAsset: 'BTC.BTC', buyAsset: 'zec.zec' } }), true)
  assert.equal(requestNamesDeniedAsset({ sellAsset: { chain: 'ZEC', asset: 'ZEC' }, buyAsset: 'BTC.BTC' }), true)
  assert.equal(requestNamesDeniedAsset({ sellAsset: { chain: 'ETH', asset: 'ZEC' }, buyAsset: 'BTC.BTC' }), false)
  assert.equal(requestNamesDeniedAsset({ asset: 'ZEC.ZEC' }), false)
  assert.equal(requestNamesDeniedAsset({ asset: 'ZEC.ZEC' }, { asset: true }), true)
  assert.equal(requestNamesDeniedAsset({ chain: 'ZEC' }, { asset: true }), true)
  assert.equal(queryNamesDeniedAsset(new URLSearchParams('from_asset=ZEC.ZEC&to_asset=BTC.BTC')), true)
  assert.equal(queryNamesDeniedAsset(new URLSearchParams('sellAsset=BTC.BTC&buyAsset=ETH.ETH')), false)

  const listed = filterListedAssetsJson(
    JSON.stringify({
      tokens: [
        { chain: 'BTC', identifier: 'BTC.BTC' },
        { chain: 'ZEC', identifier: 'ZEC.ZEC' }
      ]
    })
  )
  assert.ok(listed)
  const parsed = JSON.parse(listed) as { tokens: { identifier: string }[] }
  assert.deepEqual(
    parsed.tokens.map(token => token.identifier),
    ['BTC.BTC']
  )
  assert.equal(filterListedAssetsJson(JSON.stringify({ tokens: [{ identifier: 'BTC.BTC' }] })), null)
  const pools = filterListedAssetsJson(JSON.stringify([{ asset: 'ZEC.ZEC' }, { asset: 'BTC.BTC' }]))
  assert.deepEqual(JSON.parse(pools ?? '[]'), [{ asset: 'BTC.BTC' }])
})

test('chain status, health, the marquee, and the time machine do not offer ZEC', () => {
  const rows = buildChainStatus({
    thorMimir: {},
    mayaMimir: {},
    thorInbound: [
      { chain: 'BTC', halted: false },
      { chain: 'ZEC', halted: false }
    ],
    mayaInbound: []
  })
  assert.equal(rows.some(row => row.chain === 'ZEC'), false)
  assert.equal(rows.some(row => row.chain === 'BTC'), true)

  const health = buildNetworkHealth({
    inbound: [
      { chain: 'ZEC', halted: false },
      { chain: 'BTC', halted: false }
    ],
    mimir: {},
    pools: [
      { asset: 'ZEC.ZEC', runeDepth: '900000000000', volume24h: '1000000000' },
      { asset: 'BTC.BTC', runeDepth: '100000000000', volume24h: '1000000000' }
    ],
    runePriceUsd: 2,
    swapQueue: 0,
    outboundQueue: 0
  })
  assert.equal(health.chains.some(chain => chain.chain === 'ZEC'), false)
  assert.equal(health.pools.some(pool => pool.asset === 'ZEC.ZEC'), false)
  assert.equal(health.pools.some(pool => pool.asset === 'BTC.BTC'), true)

  assert.equal(marqueeCoins(false).some(coin => coin.ticker === 'ZEC'), false)
  assert.equal(marqueeCoins(true).some(coin => coin.ticker === 'XMR'), true)
  assert.equal(findTimeAsset('ZEC'), null)
  assert.equal(TIME_ASSETS.some(asset => asset.ticker === 'ZEC' || asset.swapSlug === 'ZEC'), false)
  const btc = findTimeAsset('BTC')
  const eth = findTimeAsset('ETH')
  assert.ok(btc && eth)
  assert.equal(swapPath(btc, eth), '/sell-BTC-buy-ETH')
})

test('faq, pair pages, sitemap, and discovery copy do not name Zcash', () => {
  const files = [
    'src/lib/faq.ts',
    'src/lib/pair-pages.ts',
    'src/app/sitemap.ts',
    'src/app/components/swap-page.tsx',
    'src/lib/agent/discovery.ts',
    'src/lib/nojs/assets.ts',
    'src/components/swap/swap-select-asset.tsx',
    'src/lib/coin-marquee.ts',
    'src/config.ts'
  ]
  for (const file of files) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.equal(/ZEC|Zcash|zcash/.test(text), false, file)
  }
})
