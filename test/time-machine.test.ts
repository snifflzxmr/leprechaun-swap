import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { findTimeAsset, swapPath } from '../src/lib/time-machine/assets.ts'
import { chartLayout, compareSwap, samplePoints } from '../src/lib/time-machine/calc.ts'
import { datePresets } from '../src/lib/time-machine/dates.ts'
import { formatUsd, resultSentence, safeTimeStamp, shareOrigin, shareText, timeSharePage, timeShareStamp } from '../src/lib/time-machine/format.ts'
import { failureMessage } from '../src/lib/time-machine/load.ts'
import { pricesFromBitfinex, pricesFromCoinGecko, pricesFromCoinbase, pricesFromKraken } from '../src/lib/time-machine/parse.ts'
import { parseQuery } from '../src/lib/time-machine/query.ts'
import { chooseSeries, seriesFrom } from '../src/lib/time-machine/series.ts'
import type { DailyPrice } from '../src/lib/time-machine/parse.ts'

const day = (date: string, usd: number): DailyPrice => ({ date, usd })

test('a fee-free swap uses amount divided by the start price', () => {
  const result = compareSwap({
    amountUsd: 500,
    date: '2024-01-01',
    today: '2024-01-03',
    from: [day('2024-01-01', 100), day('2024-01-02', 100), day('2024-01-03', 200)],
    to: [day('2024-01-01', 50), day('2024-01-02', 75), day('2024-01-03', 150)]
  })
  assert.ok(!('code' in result))
  if ('code' in result) return
  assert.equal(result.fromQty, 5)
  assert.equal(result.toQty, 10)
  assert.equal(result.holdUsd, 1000)
  assert.equal(result.swapUsd, 1500)
  assert.equal(result.differenceUsd, 500)
  assert.equal(result.differencePct, 50)
  assert.equal(result.feesIgnored, true)
  assert.deepEqual(
    result.points.map(point => point.date),
    ['2024-01-01', '2024-01-02', '2024-01-03']
  )
  assert.equal(result.points[1]?.swapUsd, 750)
})

test('holding wins when the original asset outruns the swap', () => {
  const result = compareSwap({
    amountUsd: 200,
    date: '2024-06-01',
    today: '2024-06-02',
    from: [day('2024-06-01', 40), day('2024-06-02', 80)],
    to: [day('2024-06-01', 10), day('2024-06-02', 10)]
  })
  assert.ok(!('code' in result))
  if ('code' in result) return
  assert.equal(result.holdUsd, 400)
  assert.equal(result.swapUsd, 200)
  assert.equal(result.differencePct, -50)
})

test('missing days are omitted and never filled in', () => {
  const result = compareSwap({
    amountUsd: 100,
    date: '2024-01-01',
    today: '2024-01-05',
    from: [day('2024-01-01', 10), day('2024-01-02', 10), day('2024-01-05', 20)],
    to: [day('2024-01-01', 5), day('2024-01-03', 999), day('2024-01-05', 5)]
  })
  assert.ok(!('code' in result))
  if ('code' in result) return
  assert.deepEqual(
    result.points.map(point => point.date),
    ['2024-01-01', '2024-01-05']
  )
  assert.equal(result.points.some(point => point.swapUsd === 100 * (999 / 5)), false)
  const layout = chartLayout(result.points)
  assert.ok(layout)
  const moves = layout.swapPath.match(/M/g) ?? []
  assert.equal(moves.length, 2)
  assert.equal(layout.swapPath.includes('L'), false)
})

test('a start date with no print is an error, not a nearby price', () => {
  const result = compareSwap({
    amountUsd: 100,
    date: '2020-01-01',
    today: '2024-01-02',
    from: [day('2024-01-01', 10), day('2024-01-02', 12)],
    to: [day('2020-01-01', 5), day('2024-01-02', 8)]
  })
  assert.deepEqual(result, { code: 'missing_start', side: 'from', date: '2020-01-01', firstDate: '2024-01-01', lastDate: '2024-01-02' })
  const message = failureMessage(result, findTimeAsset('ETH') ?? undefined, findTimeAsset('XMR') ?? undefined)
  assert.match(message, /No daily USD price for ETH on 2020-01-01/)
  assert.match(message, /2024-01-01/)
  assert.match(message, /left blank/)
  assert.equal(message.includes('10'), false)
})

test('today and a bad amount are refused', () => {
  assert.equal(compareSwap({ amountUsd: 0, date: '2024-01-01', today: '2024-02-01', from: [], to: [] }).code, 'bad_amount')
  assert.equal(compareSwap({ amountUsd: 10, date: '2024-02-01', today: '2024-02-01', from: [], to: [] }).code, 'not_past')
  assert.equal(parseQuery({ amount: '500', from: 'ETH', to: 'ETH', date: '2024-01-01' }, '2026-12-08').code, 'same_asset')
  assert.equal(parseQuery({ amount: '-5', from: 'ETH', to: 'XMR', date: '2024-01-01' }, '2026-12-08').code, 'bad_amount')
  assert.equal(parseQuery({ amount: '500', from: 'NOPE', to: 'XMR', date: '2024-01-01' }, '2026-12-08').code, 'unknown_asset')
})

test('presets are calendar dates, including the halvings', () => {
  const presets = datePresets('2026-12-08')
  const byId = Object.fromEntries(presets.map(preset => [preset.id, preset.date]))
  assert.equal(byId['1w'], '2026-12-01')
  assert.equal(byId['1m'], '2026-11-08')
  assert.equal(byId['6m'], '2026-06-08')
  assert.equal(byId['1y'], '2025-12-08')
  assert.equal(byId['4y'], '2022-12-08')
  assert.equal(byId['halving-2024'], '2024-04-20')
  assert.equal(byId.merge, '2022-09-15')
  assert.equal(byId['halving-2020'], '2020-05-11')
})

test('the recent public feeds win when they cover the date, otherwise a longer one is used whole', () => {
  const fetchedAt = '2026-12-08T00:00:00.000Z'
  const gecko = seriesFrom('coingecko', [day('2025-12-09', 1), day('2026-12-08', 2)], fetchedAt)
  const kraken = seriesFrom('kraken', [day('2024-12-18', 1), day('2026-12-08', 2)], fetchedAt)
  const bitfinex = seriesFrom('bitfinex', [day('2016-11-30', 1), day('2026-12-08', 2)], fetchedAt)
  assert.ok(gecko && kraken && bitfinex)
  const all = [bitfinex, kraken, gecko]
  assert.equal(chooseSeries(all, '2026-06-01')?.source, 'coingecko')
  assert.equal(chooseSeries(all, '2025-12-08')?.source, 'kraken')
  assert.equal(chooseSeries(all, '2024-04-20')?.source, 'bitfinex')
  assert.equal(chooseSeries(all, '2010-01-01'), null)
})

test('parsers keep the last print of a UTC day and drop junk', () => {
  const gecko = pricesFromCoinGecko({
    prices: [
      [Date.parse('2024-01-01T00:00:00Z'), 10],
      [Date.parse('2024-01-01T18:00:00Z'), 12],
      [Date.parse('2024-01-02T00:00:00Z'), 0],
      [Date.parse('2024-01-03T00:00:00Z'), 14]
    ]
  })
  assert.deepEqual(gecko, [day('2024-01-01', 12), day('2024-01-03', 14)])
  assert.equal(pricesFromKraken({ error: ['EGeneral:Invalid arguments'] }), null)
  assert.deepEqual(pricesFromKraken({ error: [], result: { XXMRZUSD: [[1704067200, '1', '2', '1', '9', '0', '1', 1]], last: 1 } }), [day('2024-01-01', 9)])
  assert.equal(pricesFromBitfinex(['error', 11001, 'symbol']), null)
  assert.deepEqual(pricesFromBitfinex([[1704067200000, 1, 8, 9, 1, 3]]), [day('2024-01-01', 8)])
  assert.deepEqual(pricesFromCoinbase([]), [])
  assert.deepEqual(pricesFromCoinbase([[1704067200, 1, 3, 2, 7, 4]]), [day('2024-01-01', 7)])
})

test('XMR is not a swappable pair, and a real pair links to the form', () => {
  const eth = findTimeAsset('ETH')
  const xmr = findTimeAsset('XMR')
  const btc = findTimeAsset('BTC')
  assert.ok(eth && xmr && btc)
  assert.equal(swapPath(eth, xmr), null)
  assert.equal(swapPath(xmr, eth), null)
  assert.equal(swapPath(eth, btc), '/sell-ETH-buy-BTC')
  assert.equal(swapPath(findTimeAsset('USDC') as NonNullable<typeof eth>, eth), '/sell-ETH.USDC-buy-ETH')
})

test('the share text carries the comparison and not an address', () => {
  const eth = findTimeAsset('ETH')
  const xmr = findTimeAsset('XMR')
  assert.ok(eth && xmr)
  const result = compareSwap({
    amountUsd: 500,
    date: '2025-12-08',
    today: '2026-12-08',
    from: [day('2025-12-08', 2500), day('2026-12-08', 3200)],
    to: [day('2025-12-08', 400), day('2026-12-08', 200)]
  })
  assert.ok(!('code' in result))
  if ('code' in result) return
  const sentence = resultSentence({ amountUsd: 500, from: eth, to: xmr, result })
  assert.match(sentence, /\$500\.00 of ETH into XMR on Dec 8, 2025/)
  assert.match(sentence, /if you'd held ETH/)
  const text = shareText(sentence, result.differencePct)
  assert.match(text, /Not financial advice/)
  assert.match(text, /fees and slippage ignored/i)
  assert.equal(/seed|private key|bc1|4[0-9A-Za-z]{20}/.test(text), false)
  assert.equal(formatUsd(result.swapUsd).startsWith('$'), true)
})

test('share links stay on this site or a preview host', () => {
  assert.equal(shareOrigin('evil.example', 'https'), 'https://www.leprechaunswap.io')
  assert.equal(shareOrigin('www.leprechaunswap.io', 'https'), 'https://www.leprechaunswap.io')
  assert.equal(shareOrigin('swap-git-branch.vercel.app', 'https'), 'https://swap-git-branch.vercel.app')
  assert.equal(shareOrigin('localhost:3000', 'http'), 'http://localhost:3000')
  const stamp = timeShareStamp({ date: '2024-01-01', differencePct: 12.4, swapUsd: 640.2, holdUsd: 570.4 })
  assert.equal(stamp, '2024-01-01-p124-s640-h570')
  assert.equal(safeTimeStamp(stamp), stamp)
  assert.equal(safeTimeStamp('javascript:alert(1)'), null)
  const page = timeSharePage('https://www.leprechaunswap.io', 'amount=500&from=ETH&to=BTC&date=2024-01-01', stamp)
  assert.match(page, /\/time-machine\?/)
  assert.match(page, /v=2024-01-01-p124-s640-h570/)
  assert.equal(page.endsWith('/time-machine'), false)
})

test('a thumbnail samples real points instead of inventing ones', () => {
  const points = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  const sampled = samplePoints(points, 4)
  assert.deepEqual(sampled, [1, 4, 6, 9])
  for (const point of sampled) assert.ok(points.includes(point))
})

test('the page does not call a price host from the browser', () => {
  const page = readFileSync(new URL('../src/app/time-machine/page.tsx', import.meta.url), 'utf8')
  const view = readFileSync(new URL('../src/components/time-machine/time-machine-view.tsx', import.meta.url), 'utf8')
  const copy = readFileSync(new URL('../src/components/time-machine/copy-link.tsx', import.meta.url), 'utf8')
  const chart = readFileSync(new URL('../src/components/time-machine/time-chart.tsx', import.meta.url), 'utf8')
  const footer = readFileSync(new URL('../src/components/footer/footer.tsx', import.meta.url), 'utf8')
  const menu = readFileSync(new URL('../src/components/global-menu/global-menu.tsx', import.meta.url), 'utf8')
  const sitemap = readFileSync(new URL('../src/app/sitemap.ts', import.meta.url), 'utf8')
  const bundle = page + view + copy + chart
  assert.equal(/coingecko|kraken\.com|bitfinex|coinbase|USWAP_API_KEY/i.test(bundle), false)
  assert.match(page, /Not financial advice/)
  assert.match(page, /cannot swap XMR/)
  assert.match(page, /\/nojs\/time-machine/)
  assert.match(page, /Fees and slippage are left out/)
  assert.match(view, /DISCLAIMER/)
  assert.match(view, /Try this swap now/)
  assert.match(view, /timeSharePage/)
  assert.match(footer, /Powered by THORChain/)
  assert.match(footer, /\/time-machine/)
  assert.match(menu, /\/time-machine/)
  assert.match(sitemap, /\/time-machine/)
})
