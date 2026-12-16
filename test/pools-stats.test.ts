import assert from 'node:assert/strict'
import test from 'node:test'
import { buildNetworkHealth } from '../src/lib/network-health.ts'
import { formatRatio, formatUsd, mapPoolStats, parsePoolSort, poolStatsNote, poolTotals, sortPoolRows } from '../src/lib/pools/stats.ts'

const RUNE = 0.5

test('midgard pools become depth, volume, APR, earnings, savers, and synths', () => {
  const rows = mapPoolStats({
    runePriceUsd: RUNE,
    midgardPools: [
      {
        asset: 'BTC.BTC',
        status: 'available',
        runeDepth: '200000000',
        volume24h: '100000000',
        annualPercentageRate: '0.12',
        poolAPY: '0.127',
        earnings: '40000000',
        saversAPR: '0.04',
        saversDepth: '100000000',
        synthSupply: '50000000',
        assetPriceUSD: '100'
      },
      {
        asset: 'ZEC.ZEC',
        status: 'available',
        runeDepth: '900000000',
        volume24h: '1',
        assetPriceUSD: '20'
      },
      {
        asset: 'XMR.XMR',
        status: 'staged',
        runeDepth: '100000000',
        volume24h: '0',
        assetPriceUSD: '150'
      }
    ]
  })

  assert.deepEqual(
    rows.map(row => row.asset),
    ['BTC.BTC', 'XMR.XMR']
  )
  const btc = rows[0]
  assert.ok(btc)
  assert.equal(btc.depthUsd, 2)
  assert.equal(btc.volume24hUsd, 0.5)
  assert.equal(btc.apr, 0.12)
  assert.equal(formatRatio(btc.apr), '12.00%')
  assert.equal(btc.apy, 0.127)
  assert.equal(btc.earningsUsd, 0.2)
  assert.equal(btc.saversDepthUsd, 100)
  assert.equal(btc.synthSupplyUsd, 50)
  assert.equal(btc.icon, '/networks/btc.svg')
  assert.equal(btc.xmr, false)

  const xmr = rows[1]
  assert.ok(xmr)
  assert.equal(xmr.xmr, true)
  assert.equal(xmr.status, 'staged')
  assert.equal(xmr.volume24hUsd, 0)
  assert.match(poolStatsNote({ midgard: true, thornode: false, rows }), /does not swap XMR/)
  assert.match(poolStatsNote({ midgard: true, thornode: false, rows }), /ZEC is omitted/)
})

test('thornode fallback does not invent 24h volume or APR', () => {
  const rows = mapPoolStats({
    runePriceUsd: RUNE,
    thorPools: [
      {
        asset: 'ETH.ETH',
        status: 'Available',
        balance_rune: '400000000',
        balance_asset: '200000000',
        volume_rune: '99900000000',
        savers_depth: '0',
        synth_supply: '100000000',
        synth_mint_paused: true,
        trading_halted: true
      }
    ],
    midgardPools: []
  })
  assert.equal(rows.length, 1)
  const eth = rows[0]
  assert.ok(eth)
  assert.equal(eth.status, 'available')
  assert.equal(eth.depthUsd, 4)
  assert.equal(eth.volume24hUsd, null)
  assert.equal(eth.apr, null)
  assert.equal(eth.apy, null)
  assert.equal(eth.earningsUsd, null)
  assert.equal(eth.saversDepthUsd, 0)
  assert.equal(eth.synthSupplyUsd, 1)
  assert.equal(eth.synthMintPaused, true)
  assert.equal(eth.tradingHalted, true)
  assert.equal(eth.icon, '/networks/eth.svg')
  const totals = poolTotals(rows)
  assert.equal(totals.tvlUsd, 4)
  assert.equal(totals.volume24hUsd, null)
  assert.match(poolStatsNote({ midgard: false, thornode: true, rows }), /Midgard did not answer/)
})

test('midgard depth matches the status panel formula', () => {
  const pools = [{ asset: 'BTC.BTC', status: 'available', runeDepth: '200000000', volume24h: '100000000', assetPriceUSD: '100' }]
  const mapped = mapPoolStats({ midgardPools: pools, runePriceUsd: RUNE })
  const health = buildNetworkHealth({ inbound: [], mimir: {}, pools, runePriceUsd: RUNE, swapQueue: 0, outboundQueue: 0 })
  assert.equal(mapped[0]?.depthUsd, health.pools[0]?.depthUsd)
  assert.equal(mapped[0]?.volume24hUsd, health.pools[0]?.volume24h)
})

test('sorting and a failed document produce no invented rows', () => {
  const rows = mapPoolStats({
    runePriceUsd: 2,
    midgardPools: [
      { asset: 'LTC.LTC', status: 'available', runeDepth: '100000000', annualPercentageRate: '0.01' },
      { asset: 'BCH.BCH', status: 'available', runeDepth: '300000000', annualPercentageRate: '0.2' },
      { asset: '', status: 'available', runeDepth: '1' }
    ]
  })
  assert.deepEqual(
    sortPoolRows(rows, 'apr', 'desc').map(row => row.ticker),
    ['BCH', 'LTC']
  )
  assert.deepEqual(
    sortPoolRows(rows, 'asset', 'asc').map(row => row.asset),
    ['BCH.BCH', 'LTC.LTC']
  )
  assert.equal(parsePoolSort('nope'), 'depth')
  assert.equal(mapPoolStats({ runePriceUsd: 1, midgardPools: { asset: 'BTC.BTC' } }).length, 0)
  assert.equal(formatUsd(null), '—')
  assert.equal(formatUsd(2_500_000), '$2.50m')
})
