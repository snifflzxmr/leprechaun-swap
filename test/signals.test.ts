import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { backtestSignals } from '../src/lib/signals/backtest.ts'
import { closeRangeProxy, ema, macd, rsi, wilderAtr } from '../src/lib/signals/indicators.ts'
import { assembleMarket, candlesFromCoinGecko, candlesFromKraken, overlayOhlc } from '../src/lib/signals/parse.ts'
import { parseAmount, planSpot } from '../src/lib/signals/planner.ts'
import { computeSignal, readingReasonsSum } from '../src/lib/signals/score.ts'
import { cardOrigin, cardPath, cardStamp, fixtureCard, parseCardQuery, sparkBars } from '../src/lib/signals/card.ts'
import { safeShareStamp, shareLines, sharePageUrl, xPostText } from '../src/lib/signals/share.ts'
import { corpForPath } from '../src/lib/security-headers.ts'
import { seriesFor } from '../src/lib/signals/series.ts'
import { TIP_ADDRESS, TIP_URI } from '../src/lib/signals/tip.ts'
import { qrCells, qrSvg } from '../src/lib/signals/tip-qr.ts'
import { applyThreat, buildThreat } from '../src/lib/signals/threat.ts'
import { parseFeed } from '../src/lib/signals/news.ts'
import type { Candle } from '../src/lib/signals/types.ts'
import { isValidMoneroAddress, moneroAddressKind } from '../src/lib/monero-address.ts'
import { renderSignalsDocument } from '../src/lib/nojs/signals-view.ts'
import { parseSignalAsset, signalAsset } from '../src/lib/signals/asset.ts'
import { hasHitRate } from '../src/lib/signals/calibration.ts'
import { ZANO_PRIVATE_HREF } from '../src/lib/coin-marquee.ts'
import jsQR from 'jsqr'

const OWNER_ADDRESS = '85uf8nsQir451XzTt5jGiZEmWjp4Vzwy6WGjdeT9zGYyJmn4XKJRhtACQo8xTG4Q21S4KgNEWQB2z2GXkKk8QJrQ3jM4Kva'
const OWNER_URI = `monero:${OWNER_ADDRESS}`

function decodeQr(rows: boolean[][]): string | null {
  const count = rows.length
  const scale = 4
  const margin = 4
  const dim = (count + margin * 2) * scale
  const data = new Uint8ClampedArray(dim * dim * 4)
  data.fill(255)
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!rows[row]?.[col]) continue
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const px = (col + margin) * scale + x
          const py = (row + margin) * scale + y
          const index = (py * dim + px) * 4
          data[index] = 0
          data[index + 1] = 0
          data[index + 2] = 0
          data[index + 3] = 255
        }
      }
    }
  }
  return jsQR(data, dim, dim)?.data ?? null
}

function qrRowsFromSvg(svg: string): boolean[][] {
  const positions: Array<{ x: number; y: number }> = []
  for (const match of svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1"\/>/g)) {
    positions.push({ x: Number(match[1]), y: Number(match[2]) })
  }
  const minX = Math.min(...positions.map(cell => cell.x))
  const minY = Math.min(...positions.map(cell => cell.y))
  const maxX = Math.max(...positions.map(cell => cell.x))
  const maxY = Math.max(...positions.map(cell => cell.y))
  const rows: boolean[][] = []
  for (let y = minY; y <= maxY; y++) rows.push(Array.from({ length: maxX - minX + 1 }, () => false))
  for (const cell of positions) {
    const row = rows[cell.y - minY]
    if (!row) throw new Error('qr row missing')
    row[cell.x - minX] = true
  }
  return rows
}

function near(actual: number | null, expected: number, places = 6) {
  assert.ok(actual !== null)
  assert.ok(Math.abs(actual - expected) < 10 ** -places, `${actual} !~ ${expected}`)
}

function candles(closes: number[], volume = 100): Candle[] {
  const day = 86_400_000
  return closes.map((close, index) => ({
    t: Date.UTC(2024, 0, 1) + index * day,
    o: close,
    h: close * 1.01,
    l: close * 0.99,
    c: close,
    v: volume + index
  }))
}

test('EMA is seeded with the simple average', () => {
  const series = ema([1, 2, 3, 4, 5], 3)
  assert.equal(series[0], null)
  assert.equal(series[1], null)
  near(series[2], 2, 8)
  near(series[3], 3, 8)
  near(series[4], 4, 8)
})

test('Wilder RSI matches a hand-worked window', () => {
  const series = rsi([10, 11, 12, 11, 13, 14, 13], 3)
  near(series[3], 66.6666666667, 6)
  near(series[4], 83.3333333333, 6)
  near(series[5], 87.8787878788, 6)
  near(series[6], 62.3655913978, 6)
  const flat = rsi(Array.from({ length: 20 }, () => 50), 14)
  near(flat[14], 50, 8)
})

test('MACD histogram is the line minus its signal average', () => {
  const values = [10, 10, 10, 11, 12, 12, 11, 13, 14, 13, 15, 16]
  const points = macd(values, 3, 5, 3)
  const last = points[points.length - 1]
  near(last?.line ?? null, 0.72407747, 5)
  near(last?.signal ?? null, 0.62744458, 5)
  near(last?.histogram ?? null, 0.09663289, 5)
})

test('Wilder ATR uses true range', () => {
  const atr = wilderAtr(
    [
      { h: 10, l: 10, c: 10 },
      { h: 12, l: 9, c: 11 },
      { h: 11, l: 8, c: 9 },
      { h: 14, l: 9, c: 13 },
      { h: 15, l: 12, c: 14 }
    ],
    3
  )
  near(atr, 3.4444444444, 6)
  assert.ok(closeRangeProxy([100, 101, 100, 102, 101, 100], 5) >= 1.2)
})

test('a rising series leans buy and a falling series leans sell', () => {
  const up = computeSignal({
    candles: candles(Array.from({ length: 220 }, (_, index) => 100 + index * 0.8)),
    risk: 'normal',
    timeframe: 'swing'
  })
  const down = computeSignal({
    candles: candles(Array.from({ length: 220 }, (_, index) => 300 - index * 0.8)),
    risk: 'normal',
    timeframe: 'swing'
  })
  const flat = computeSignal({
    candles: candles(Array.from({ length: 80 }, () => 120), 0).map(candle => ({ ...candle, h: candle.c, l: candle.c, v: null })),
    risk: 'normal',
    timeframe: 'swing'
  })
  assert.ok(up)
  assert.ok(down)
  assert.ok(flat)
  assert.equal(up.signal, 'BUY')
  assert.equal(down.signal, 'SELL')
  assert.equal(flat.signal, 'HOLD')
  assert.equal(up.score, readingReasonsSum(up))
  assert.equal(down.score, readingReasonsSum(down))
  assert.ok(up.score <= 100 && down.score >= -100)
  assert.ok(up.levels.stop < up.price && up.price < up.levels.tp1 && up.levels.tp1 < up.levels.tp2)
  assert.ok(down.levels.stop > down.price && down.price > down.levels.tp1 && down.levels.tp1 > down.levels.tp2)
  assert.ok(up.confidence >= 8 && up.confidence <= 90)
  const partSum = up.confidenceParts.reduce((sum, part) => sum + part.points, 0)
  assert.equal(up.confidence, Math.max(8, Math.min(90, partSum)))
  assert.equal(up.reasons.some(reason => /trace|on-chain/i.test(reason.detail)), false)
})

test('threat watch is headlines and stats, and a critical buy is held', () => {
  const up = computeSignal({
    candles: candles(Array.from({ length: 220 }, (_, index) => 100 + index * 0.8)),
    risk: 'aggressive',
    timeframe: 'swing'
  })
  assert.ok(up)
  const calm = buildThreat({ reading: up, news: [], newsState: 'ready', stale: false })
  assert.equal(/trace|on-chain|blockchain analysis/i.test(JSON.stringify(calm)), false)
  const hot = buildThreat({
    reading: up,
    news: [{ title: 'Kraken hot wallet exploit drains funds', link: 'https://example.com/a', source: 'Example', publishedAt: null, summary: 'Withdrawals paused' }],
    newsState: 'ready',
    stale: false
  })
  assert.ok(hot.score >= 38)
  assert.equal(hot.level === 'Clear', false)
  const blocked = applyThreat({ ...up, signal: 'BUY' }, { ...hot, score: 80, level: 'Critical' })
  assert.equal(blocked.signal, 'HOLD')
  assert.ok(blocked.confidence <= up.confidence)
  assert.equal(blocked.score, up.score)
  const down = buildThreat({ reading: null, news: [], newsState: 'down', stale: false })
  assert.ok(down.flags.some(flag => flag.label.includes('did not load')))
})

test('past calls on a climb are mostly hits, and the label is not a forecast', () => {
  const result = backtestSignals({
    candles: candles(Array.from({ length: 180 }, (_, index) => 50 + index)),
    risk: 'aggressive',
    timeframe: 'swing'
  })
  assert.ok(result.buys > 0)
  assert.ok((result.hitRate ?? 0) >= 70)
  assert.equal(result.horizonLabel, '7 days')
})

test('the planner is spot only and pauses buys on a sell call', () => {
  const sell = planSpot({ signal: 'SELL', price: 200, holdings: 2, budget: 1000, risk: 'normal', currency: 'usd' })
  assert.equal(sell.deploy, 0)
  assert.equal(sell.buysPaused, true)
  assert.equal(sell.holdingsValue, 400)
  const buy = planSpot({ signal: 'BUY', price: 200, holdings: 0, budget: 1000, risk: 'normal', currency: 'usd' })
  assert.equal(buy.size, 0.55)
  assert.ok(buy.size <= 1)
  near(buy.starter + buy.ladder1 + buy.ladder2, buy.deploy, 8)
  assert.equal(parseAmount('-1'), null)
  assert.equal(parseAmount('1e2'), null)
  assert.equal(parseAmount('12.5'), 12.5)
})

test('the displayed tip address and QR payload are the owner address', () => {
  assert.equal(TIP_ADDRESS, OWNER_ADDRESS)
  assert.equal(TIP_ADDRESS.length, 95)
  assert.equal(moneroAddressKind(TIP_ADDRESS), 'subaddress')
  assert.equal(isValidMoneroAddress(TIP_ADDRESS), true)
  assert.equal(TIP_URI, OWNER_URI)

  const tipJar = readFileSync(new URL('../src/components/signals/tip-jar.tsx', import.meta.url), 'utf8')
  assert.match(tipJar, /\{TIP_ADDRESS\}/)
  assert.match(tipJar, /QR payload: \{TIP_URI\}/)
  assert.match(tipJar, /qrCells\(TIP_URI\)/)
  assert.equal(decodeQr(qrCells(TIP_URI)), OWNER_URI)

  const page = renderSignalsDocument({
    theme: 'forest',
    currency: 'usd',
    timeframe: 'swing',
    market: null,
    marketError: null,
    reading: null,
    threat: null,
    news: { ok: false, stale: false, fetchedAt: null, items: [], error: 'down' }
  })
  const shown = page.match(/<p class="mono">([^<]*)<\/p>/)
  const payload = page.match(/QR payload: ([^<]+)</)
  assert.equal(shown?.[1], OWNER_ADDRESS)
  assert.equal(payload?.[1], OWNER_URI)
  const svg = page.match(/<svg[^>]*aria-label="Monero QR code for the tip address"[^>]*>[\s\S]*?<\/svg>/)
  assert.ok(svg)
  assert.equal(svg[0], qrSvg(OWNER_URI, 'Monero QR code for the tip address'))
  assert.equal(decodeQr(qrRowsFromSvg(svg[0])), OWNER_URI)
})

test('share text leaves holdings out', () => {
  const lines = shareLines(
    {
      signal: 'HOLD',
      score: 4,
      confidence: 40,
      regime: 'Chop / range',
      priceLabel: '$100.00',
      change24h: '+1.00%',
      reasons: [{ label: 'RSI is in the middle of its range', detail: '14-bar RSI is 50.0.' }],
      source: 'CoinGecko',
      stale: false,
      asOf: '2026-01-01 00:00 UTC',
      currency: 'usd',
      risk: 'normal',
      timeframe: 'swing',
      riskLabel: 'Normal',
      timeframeLabel: 'Swing',
      stamp: 'HOLD-4-10000'
    },
    'https://www.leprechaunswap.io/signals'
  )
  const text = lines.join('\n')
  assert.match(text, /Not financial advice/)
  assert.match(text, /cannot swap XMR/)
  assert.equal(/holding|budget|leverage/i.test(text), false)
  const post = xPostText(
    { signal: 'SELL', score: -62, regime: 'Bear trend', priceLabel: '$338.50', change24h: '-3.80%' },
    'https://www.leprechaunswap.io/signals'
  )
  assert.match(post, /SELL/)
  assert.equal(/holding|budget/i.test(post), false)
  assert.ok(post.length < 280)
})

test('the share card query is the reading, not the planner', () => {
  const params = new URLSearchParams('currency=eur&timeframe=scalp&risk=aggressive&theme=plasma&holdings=12&budget=99&preview=sell')
  const query = parseCardQuery(params)
  assert.deepEqual(query, { currency: 'eur', timeframe: 'scalp', risk: 'aggressive', theme: 'plasma', preview: 'sell' })
  assert.equal('holdings' in query, false)
  assert.equal(fixtureCard('buy', 'forest').signal, 'BUY')
  assert.equal(fixtureCard('sell', 'plasma').signal, 'SELL')
  assert.equal(fixtureCard('hold', 'forest').signal, 'HOLD')
  assert.equal(cardStamp('SELL', -62.2, 338.54), 'SELL--62-33854')
  assert.equal(sparkBars([1, 2, 3, 4], 2).length, 2)
  assert.equal(cardOrigin({ get: () => 'evil.example' }), 'https://www.leprechaunswap.io')
  assert.equal(
    cardOrigin({
      get: name => (name === 'x-forwarded-host' ? null : name === 'host' ? 'localhost:3000' : 'http')
    }),
    'http://localhost:3000'
  )
  assert.match(cardPath('https://www.leprechaunswap.io', query, 'SELL--62-33854'), /\/signals\/card\?/)
  assert.match(cardPath('https://www.leprechaunswap.io', query, 'SELL--62-33854', 'btc'), /\/signals\/btc\/card\?/)
  assert.equal(cardPath('https://www.leprechaunswap.io', query, 'SELL--62-33854', 'btc').includes('/signals/card?'), false)
  for (const id of ['xmr', 'zano', 'btc', 'eth', 'ltc', 'bch', 'doge', 'avax', 'bnb', 'atom', 'rune', 'xrp', 'sol', 'trx', 'base']) {
    const path = cardPath('https://www.leprechaunswap.io', query, 'HOLD-4-217', id)
    assert.match(path, /[?&]v=HOLD-4-217/)
    assert.equal(path.includes(signalAsset(id).cardPath), true)
  }
  const share = readFileSync(new URL('../src/components/signals/share-card.tsx', import.meta.url), 'utf8')
  const page = readFileSync(new URL('../src/components/signals/signals-screen.tsx', import.meta.url), 'utf8')
  assert.match(share, /navigator\.canShare/)
  assert.match(share, /ClipboardItem/)
  assert.match(share, /x\.com\/intent\/post/)
  assert.equal(/holdings=|budget=/.test(share), false)
  assert.match(share, /does not include holdings/)
  assert.match(share, /\/api\/signals\/card/)
  assert.match(share, /price: view\.price/)
  assert.match(page, /summary_large_image/)
  assert.match(page, /width: 1200/)
  assert.match(page, /height: 630/)
  assert.match(page, /sharePageUrl/)
  assert.match(share, /sharePageUrl/)
  const shared = sharePageUrl('https://www.leprechaunswap.io', 'SELL--81-34788')
  assert.equal(shared, 'https://www.leprechaunswap.io/signals?c=SELL--81-34788')
  assert.equal(shared.includes('/signals?c='), true)
  assert.equal(shared.endsWith('/signals'), false)
  assert.equal(safeShareStamp('SELL--81-34788'), 'SELL--81-34788')
  assert.equal(safeShareStamp('https://evil.example'), null)
  assert.equal(corpForPath('/signals/card', false), 'cross-origin')
  assert.equal(corpForPath('/signals/btc/card', false), 'cross-origin')
  assert.equal(corpForPath('/signals/ltc/card', false), 'cross-origin')
  assert.equal(corpForPath('/time-machine/card', false), 'cross-origin')
  assert.equal(corpForPath('/og-image.png', false), 'cross-origin')
  assert.equal(corpForPath('/bazaar-og-image.png', false), 'cross-origin')
  assert.equal(corpForPath('/signals', false), 'same-origin')
  assert.equal(corpForPath('/signals/btc', false), 'same-origin')
  assert.equal(sharePageUrl('https://www.leprechaunswap.io', 'SELL--81-34788', 'btc'), 'https://www.leprechaunswap.io/signals/btc?c=SELL--81-34788')
  assert.equal(sharePageUrl('https://www.leprechaunswap.io', 'SELL--81-34788', 'ltc'), 'https://www.leprechaunswap.io/signals/ltc?c=SELL--81-34788')
  const robots = readFileSync(new URL('../src/app/robots.ts', import.meta.url), 'utf8')
  assert.match(robots, /Twitterbot/)
  assert.match(robots, /\/signals\/card/)
})

test('the on-page share preview is a centered hero and the unfurl image stays 1200x630', () => {
  const share = readFileSync(new URL('../src/components/signals/share-card.tsx', import.meta.url), 'utf8')
  const dashboard = readFileSync(new URL('../src/components/signals/signals-dashboard.tsx', import.meta.url), 'utf8')
  const cardImage = readFileSync(new URL('../src/lib/signals/card-image.tsx', import.meta.url), 'utf8')
  assert.match(share, /mx-auto w-full max-w-\[480px\]/)
  assert.match(share, /justify-center/)
  assert.match(share, /aspect-\[1200\/630\]/)
  assert.match(share, /width=\{1200\}/)
  assert.match(share, /height=\{630\}/)
  assert.equal(share.includes('h-auto w-full rounded-2xl border'), true)
  assert.equal(share.includes('mt-4 h-auto w-full rounded-2xl'), false)
  const hero = dashboard.indexOf('<ShareActions')
  const data = dashboard.indexOf('<StatusLine')
  assert.ok(hero > 0 && data > hero)
  assert.equal(/HistoryTable[\s\S]{0,80}ShareActions/.test(dashboard), false)
  assert.match(cardImage, /export const CARD_WIDTH = 1200/)
  assert.match(cardImage, /export const CARD_HEIGHT = 630/)
  assert.equal(/swaps are live|swap XMR now/i.test(share), false)
})

test('market assembly prefers CoinGecko and does not invent a series', () => {
  const daily = candles(Array.from({ length: 40 }, (_, index) => 100 + index))
  const now = daily[daily.length - 1].t + 3 * 60 * 60 * 1000
  const empty = assembleMarket({ currency: 'usd', now, geckoDaily: null, geckoHourly: null, ticker: null, krakenDaily: null, krakenHourly: null })
  assert.equal(empty, null)
  const market = assembleMarket({
    currency: 'usd',
    now,
    geckoDaily: daily,
    geckoHourly: null,
    ticker: { price: 140, change24h: 1, change7d: 4, marketCap: 5_000_000_000, volume24h: 80_000_000, high24h: 141, low24h: 138 },
    krakenDaily: null,
    krakenHourly: null
  })
  assert.ok(market)
  assert.equal(market.ok, true)
  assert.equal(market.price, 140)
  assert.equal(market.ohlc, false)
  assert.match(market.note, /close-to-close/)
  const kraken = candlesFromKraken(
    { error: [], result: { XXMRZUSD: daily.map(candle => [candle.t / 1000, candle.o, candle.h, candle.l, candle.c, candle.c, 10, 1]) } },
    'usd'
  )
  assert.equal(kraken?.length, 40)
  const over = overlayOhlc(daily, kraken ?? [])
  assert.ok(over.matched >= 30)
  assert.ok(over.candles.every(candle => candle.h >= candle.c && candle.l <= candle.c))
  const gecko = candlesFromCoinGecko({ prices: [[now, 10], [now + 86_400_000, 11]], total_volumes: [[now, 5], [now + 86_400_000, 6]] }, 'usd')
  assert.equal(gecko?.length, 2)
  const old = assembleMarket({
    currency: 'usd',
    now: daily[daily.length - 1].t + 200 * 86_400_000,
    geckoDaily: daily,
    geckoHourly: null,
    ticker: null,
    krakenDaily: null,
    krakenHourly: null
  })
  assert.equal(old, null)
})

test('a short Monero feed parses without inventing items', () => {
  const items = parseFeed(
    `<?xml version="1.0"?><rss><channel><item><title>GUI release</title><link>https://www.getmonero.org/2026/01/01/release.html</link><pubDate>Thu, 01 Jan 2026 00:00:00 GMT</pubDate><description><![CDATA[<p>Fluorine</p>]]></description></item></channel></rss>`,
    'getmonero.org'
  )
  assert.equal(items.length, 1)
  assert.equal(items[0]?.title, 'GUI release')
  assert.match(items[0]?.summary ?? '', /Fluorine/)
  assert.equal(parseFeed('<rss></rss>', 'none').length, 0)
  const escaped = parseFeed(
    '<rss><channel><item><title>A &amp;lt; B &amp;amp; C</title><link>https://example.com/a</link></item></channel></rss>',
    'example'
  )
  assert.equal(escaped[0]?.title, 'A &lt; B &amp; C')
})

test('scalp falls back to daily bars when hourly history is missing', () => {
  const daily = candles(Array.from({ length: 40 }, (_, index) => 80 + index))
  const market = assembleMarket({
    currency: 'eur',
    now: daily[daily.length - 1].t + 60 * 60 * 1000,
    geckoDaily: daily,
    geckoHourly: null,
    ticker: null,
    krakenDaily: null,
    krakenHourly: null
  })
  assert.ok(market)
  const series = seriesFor(market, 'scalp')
  assert.equal(series.barHours, 24)
  assert.match(series.note ?? '', /Hourly prices were missing/)
})

test('the page stays on our origin and keeps the disclaimer and tip', () => {
  const dashboard = readFileSync(new URL('../src/components/signals/signals-dashboard.tsx', import.meta.url), 'utf8')
  const page = readFileSync(new URL('../src/components/signals/signals-screen.tsx', import.meta.url), 'utf8')
  const tip = readFileSync(new URL('../src/lib/signals/tip.ts', import.meta.url), 'utf8')
  const footer = readFileSync(new URL('../src/components/footer/footer.tsx', import.meta.url), 'utf8')
  const sitemap = readFileSync(new URL('../src/app/sitemap.ts', import.meta.url), 'utf8')
  const menu = readFileSync(new URL('../src/components/global-menu/global-menu.tsx', import.meta.url), 'utf8')
  assert.match(dashboard, /\/api\/signals\/market\?currency=/)
  assert.match(dashboard, /\/api\/signals\/news/)
  assert.equal(/coingecko|kraken\.com|getmonero\.org\/feed|cryptocompare|USWAP_API_KEY/i.test(dashboard), false)
  assert.match(page, /Educational only/)
  assert.match(page, /cannot swap XMR/)
  assert.match(page, /Buy me a Blunt/)
  assert.match(page, /nojsPath/)
  assert.equal(tip.includes(OWNER_ADDRESS), true)
  assert.match(footer, /Powered by THORChain/)
  assert.match(footer, /Signals/)
  assert.match(footer, /href: '\/signals'/)
  assert.equal(footer.includes("'/signals/btc'"), false)
  assert.match(sitemap, /\/signals/)
  assert.match(sitemap, /\/signals\/btc/)
  assert.match(sitemap, /\/signals\/all/)
  assert.match(menu, /href: '\/signals'/)
  assert.equal(menu.includes("'/signals/btc'"), false)
  assert.equal(/guaranteed profit|you will make|swap XMR on/i.test(page + dashboard), false)
  const copy = readFileSync(new URL('../src/lib/signals/asset.ts', import.meta.url), 'utf8')
  assert.match(copy, /No leverage/)
  assert.match(copy, /does not trace/)
  assert.match(dashboard, /copy\.planner/)
  assert.match(dashboard, /copy\.threat/)
  const btcPage = readFileSync(new URL('../src/app/signals/btc/page.tsx', import.meta.url), 'utf8')
  assert.match(btcPage, /asset="btc"/)
  assert.match(page, /Educational only/)
  assert.match(page, /not financial advice/)
  assert.match(page, /shareCannot/)
  assert.match(copy, /does not place an order/)
  assert.match(page, /cannot swap XMR/)
  assert.match(copy, /bitcoin-symbol\.svg/)
  assert.match(copy, /\/nojs\/signals\/btc/)
  assert.equal(/cannot swap BTC|swaps are live|guaranteed profit/i.test(page + btcPage), false)
  const btcLines = shareLines(
    {
      signal: 'HOLD',
      score: 4,
      confidence: 54,
      regime: 'Chop / range',
      priceLabel: '$94,000',
      change24h: '+1.00%',
      reasons: [{ label: 'RSI is in the middle of its range', detail: '14-bar RSI is 50.0.' }],
      source: 'CoinGecko',
      stale: false,
      asOf: '2026-01-01 00:00 UTC',
      currency: 'usd',
      risk: 'normal',
      timeframe: 'swing',
      riskLabel: 'Normal',
      timeframeLabel: 'Swing',
      stamp: 'HOLD-4-9400000',
      asset: 'btc'
    },
    'https://www.leprechaunswap.io/signals/btc?c=HOLD-4-9400000'
  ).join('\n')
  assert.match(btcLines, /BTC signal: HOLD/)
  assert.match(btcLines, /Not financial advice/)
  assert.match(btcLines, /does not place an order/)
  assert.equal(/cannot swap BTC/.test(btcLines), false)
})

test('zano is a signal coin and zec stays out', () => {
  assert.equal(parseSignalAsset('zano'), 'zano')
  assert.equal(parseSignalAsset('zec'), null)
  assert.equal(parseSignalAsset('ZEC'), null)
  const asset = signalAsset('zano')
  assert.equal(asset.pagePath, '/signals/zano')
  assert.equal(asset.cardPath, '/signals/zano/card')
  assert.equal(asset.nojsPath, '/nojs/signals/zano')
  assert.equal(asset.geckoId, 'zano')
  assert.deepEqual(asset.pairs, {})
  assert.equal(asset.logo, '/networks/zano.svg')
  assert.equal(asset.cardLogo, 'public/signals/zano.png')
  assert.equal(asset.plasmaSpark, '#18CFD7')
  assert.equal(asset.swapHref, ZANO_PRIVATE_HREF)
  assert.equal(asset.swapHref?.includes('private=true'), true)
  assert.match(asset.pageDescription, /kyc\.rip/)
  assert.match(asset.pageDescription, /not a THORChain swap/)
  assert.equal(/swaps are live|guaranteed profit/i.test(asset.pageDescription + asset.shareCannot), false)
  assert.equal(hasHitRate('zano'), true)
  assert.equal(hasHitRate('xmr'), true)
  assert.equal(hasHitRate('btc'), true)
  const png = readFileSync(new URL('../public/signals/zano.png', import.meta.url))
  assert.ok(png.length > 1000)
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(png.subarray(12, 16).toString(), 'IHDR')
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  assert.equal(width, height)
  assert.ok(width >= 512)
  const svg = readFileSync(new URL('../public/networks/zano.svg', import.meta.url), 'utf8')
  assert.match(svg, /viewBox="0 0 64 64"/)
  assert.match(svg, /preserveAspectRatio="xMidYMid meet"/)
  assert.match(svg, /#0B1035/)
  assert.match(svg, /#18CFD7/)
  assert.match(svg, /#498FFD/)
  assert.match(svg, /#2950FF/)
  assert.match(svg, /translate\(14\.14 14\)/)
  assert.equal(/#7E3FFF|#A366FF|#601EFE/.test(svg), false)
  const text = shareLines(
    {
      signal: 'HOLD',
      score: 4,
      confidence: 53,
      regime: 'Chop / range',
      priceLabel: '$2.17',
      change24h: '-0.63%',
      reasons: [{ label: 'RSI is in the middle of its range', detail: '14-bar RSI is 50.0.' }],
      source: 'CoinGecko',
      stale: false,
      asOf: '2026-12-17 00:00 UTC',
      currency: 'usd',
      risk: 'normal',
      timeframe: 'swing',
      riskLabel: 'Normal',
      timeframeLabel: 'Swing',
      stamp: 'HOLD-4-217',
      asset: 'zano'
    },
    'https://www.leprechaunswap.io/signals/zano?c=HOLD-4-217'
  ).join('\n')
  assert.match(text, /ZANO signal: HOLD/)
  assert.match(text, /kyc\.rip/)
  assert.match(text, /not a THORChain swap/)
  assert.equal(/swaps are live/i.test(text), false)
  const page = renderSignalsDocument({
    theme: 'forest',
    currency: 'usd',
    timeframe: 'swing',
    market: null,
    marketError: null,
    reading: null,
    threat: null,
    news: { ok: true, stale: false, fetchedAt: null, items: [] },
    asset: 'zano'
  })
  assert.match(page, /\/sell-BTC-buy-ZANO\?private=true/)
  assert.match(page, /kyc\.rip/)
  assert.match(page, /ZANO signals/)
})
