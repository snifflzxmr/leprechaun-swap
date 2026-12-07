import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  downsample,
  quoteFromCoinCap,
  quoteFromCoinGeckoChart,
  quoteFromCoinGeckoPrice,
  quoteFromKrakenOhlc
} from '../src/lib/xmr-price.ts'

const layout = readFileSync(new URL('../src/app/layout.tsx', import.meta.url), 'utf8')
const ticker = readFileSync(new URL('../src/components/xmr-ticker.tsx', import.meta.url), 'utf8')
const route = readFileSync(new URL('../src/app/api/xmr-price/route.ts', import.meta.url), 'utf8')
const headers = readFileSync(new URL('../src/lib/security-headers.ts', import.meta.url), 'utf8')

test('coingecko price and chart become one quote', () => {
  const price = quoteFromCoinGeckoPrice({ monero: { usd: 305.12, usd_24h_change: 1.5 } })
  assert.deepEqual(price, { usd: 305.12, change24h: 1.5 })
  assert.equal(quoteFromCoinGeckoPrice({ monero: { usd: 0, usd_24h_change: 1 } }), null)
  const chart = quoteFromCoinGeckoChart({
    prices: [
      [1, 100],
      [2, 110],
      [3, 120]
    ]
  })
  assert.equal(chart?.usd, 120)
  assert.ok(chart && chart.change24h > 19 && chart.change24h < 21)
  assert.deepEqual(chart?.sparkline, [100, 110, 120])
})

test('kraken candles and coincap history are fallbacks', () => {
  const candles = Array.from({ length: 30 }, (_, index) => [index, '1', '2', '0.5', String(100 + index), '1', '1', 1])
  const kraken = quoteFromKrakenOhlc({ result: { XXMRZUSD: candles, last: 30 } })
  assert.equal(kraken?.usd, 129)
  assert.equal(kraken?.sparkline[0], 106)
  assert.equal(kraken?.sparkline.at(-1), 129)

  const coincap = quoteFromCoinCap(
    { data: { priceUsd: '300.5', changePercent24Hr: '-1.25' } },
    { data: [{ priceUsd: '290' }, { priceUsd: '300.5' }] }
  )
  assert.equal(coincap?.usd, 300.5)
  assert.equal(coincap?.change24h, -1.25)
  assert.deepEqual(coincap?.sparkline, [290, 300.5])
  assert.equal(quoteFromCoinCap({ data: { priceUsd: 'nope', changePercent24Hr: '1' } }, {}), null)
})

test('sparkline downsample keeps the ends', () => {
  const series = Array.from({ length: 100 }, (_, index) => index + 1)
  const sampled = downsample(series, 5)
  assert.equal(sampled.length, 5)
  assert.equal(sampled[0], 1)
  assert.equal(sampled.at(-1), 100)
})

test('the ticker is mounted once and the browser only calls our route', () => {
  assert.equal(layout.split('<XmrTicker').length, 2)
  assert.match(ticker, /fetch\('\/api\/xmr-price'\)/)
  assert.equal(/coingecko|kraken|coincap/i.test(ticker), false)
  assert.match(ticker, /\/widget/)
  assert.equal(/console\.(log|info|debug|warn|error)/.test(route), false)
  assert.equal(headers.includes('coingecko'), false)
  assert.match(headers, /connect-src 'self'/)
})
