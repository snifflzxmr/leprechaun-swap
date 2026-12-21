import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { NO_STORE_HEADERS } from '../src/lib/cdn-cache.ts'
import { SIGNAL_ASSET_IDS, signalAsset } from '../src/lib/signals/asset.ts'
import { loadCardModel } from '../src/lib/signals/card.ts'
import { handleSignalCard, resetSignalCardCache } from '../src/lib/signals/card-handler.ts'
import { ageSignalMarketCache, getSignalMarket, paprikaIdFor, resetSignalMarketCache } from '../src/lib/signals/market.ts'
import { computeSignal } from '../src/lib/signals/score.ts'
import { seriesFor } from '../src/lib/signals/series.ts'
import {
  assembleMarket,
  candlesFromPaprika,
  convertUsdMarket,
  paprikaFxRate,
  tickerFromPaprika
} from '../src/lib/signals/parse.ts'
import { formatPrice } from '../src/lib/signals/format.ts'
import { cardStamp } from '../src/lib/signals/share.ts'

const DAY = 86_400_000

function request(path: string, ip: string) {
  return new NextRequest(`https://www.leprechaunswap.io${path}`, {
    headers: {
      host: 'www.leprechaunswap.io',
      'x-vercel-forwarded-for': ip
    }
  })
}

function geckoChart(days: number, price: number, now: number) {
  const prices = Array.from({ length: days }, (_, index) => [now - (days - 1 - index) * DAY, price + index * 0.01])
  return { prices, total_volumes: prices.map(point => [point[0], 1000]) }
}

function geckoTicker(price: number) {
  return [
    {
      current_price: price,
      price_change_percentage_24h: 1.2,
      price_change_percentage_7d_in_currency: 3.4,
      market_cap: 30_000_000,
      total_volume: 90_000,
      high_24h: price * 1.02,
      low_24h: price * 0.98
    }
  ]
}

function paprikaHistory(days: number, price: number, now: number) {
  return Array.from({ length: days }, (_, index) => ({
    timestamp: new Date(now - (days - 1 - index) * DAY).toISOString(),
    price: price + index * 0.01,
    volume_24h: 1200,
    market_cap: 31_000_000
  }))
}

function paprikaTicker(usd: number) {
  return {
    id: 'zano-zano',
    quotes: {
      USD: { price: usd, percent_change_24h: 0.5, percent_change_7d: -1.2, market_cap: 31_000_000, volume_24h: 8000 },
      EUR: { price: usd * 0.92, percent_change_24h: 0.4, percent_change_7d: -1.1, market_cap: 28_000_000, volume_24h: 7000 },
      GBP: { price: usd * 0.78, percent_change_24h: 0.3, percent_change_7d: -1.0, market_cap: 24_000_000, volume_24h: 6000 },
      BTC: { price: usd / 45_000, percent_change_24h: 0.2, percent_change_7d: -0.9, market_cap: 700, volume_24h: 0.2 }
    }
  }
}

async function withFetch(impl: (url: string) => Response | Promise<Response>, run: () => Promise<void>) {
  const original = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    return impl(url)
  }) as typeof fetch
  try {
    await run()
  } finally {
    globalThis.fetch = original
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function requestUrl(url: string): URL | null {
  try {
    return new URL(url)
  } catch {
    return null
  }
}

function hostIs(url: string, host: string): boolean {
  const parsed = requestUrl(url)
  if (!parsed) return false
  return parsed.hostname === host || parsed.hostname.endsWith(`.${host}`)
}

function pathHas(url: string, part: string): boolean {
  return requestUrl(url)?.pathname.includes(part) ?? false
}

function queryHas(url: string, part: string): boolean {
  return requestUrl(url)?.search.includes(part) ?? false
}

test('share cards stamp every asset and keep live TTLs close to the market reading', () => {
  const share = readFileSync(new URL('../src/components/signals/share-card.tsx', import.meta.url), 'utf8')
  const handler = readFileSync(new URL('../src/lib/signals/card-handler.ts', import.meta.url), 'utf8')
  const screen = readFileSync(new URL('../src/components/signals/signals-screen.tsx', import.meta.url), 'utf8')
  assert.match(readFileSync(new URL('../src/app/api/signals/market/route.ts', import.meta.url), 'utf8'), /NO_STORE_HEADERS/)
  assert.match(share, /\/api\/signals\/card/)
  assert.equal(share.includes('cardUrl(view, theme)'), false)
  assert.match(handler, /NO_STORE_HEADERS/)
  assert.equal(handler.includes('pngCache'), false)
  assert.match(screen, /cardPath\(origin, query, requested, assetId\)/)
  assert.equal(screen.includes('loadCardModel'), false)
  assert.equal(screen.includes("assetId === 'xmr' || assetId === 'btc'"), false)
  for (const id of SIGNAL_ASSET_IDS) {
    assert.equal(paprikaIdFor(id).includes('-'), true)
    assert.equal(signalAsset(id).cardPath.startsWith('/signals'), true)
  }
  assert.equal(paprikaIdFor('zano'), 'zano-zano')
  assert.equal(cardStamp('HOLD', 4, 2.17), 'HOLD-4-217')
})

test('CoinPaprika history and FX quotes convert a USD reading', () => {
  const now = Date.UTC(2026, 11, 21)
  const daily = candlesFromPaprika(paprikaHistory(40, 2.0, now), 'usd')
  assert.equal(daily?.length, 40)
  assert.equal(candlesFromPaprika(paprikaHistory(40, 2.0, now), 'eur'), null)
  const ticker = tickerFromPaprika(paprikaTicker(2.17), 'usd')
  assert.equal(ticker?.price, 2.17)
  const market = assembleMarket({
    currency: 'usd',
    now: now + 3_600_000,
    geckoDaily: null,
    geckoHourly: null,
    ticker,
    krakenDaily: null,
    krakenHourly: null,
    fallbackDaily: daily,
    fallbackSource: 'CoinPaprika'
  })
  assert.ok(market)
  assert.equal(market.source, 'CoinPaprika')
  assert.match(market.note, /CoinPaprika/)
  const rate = paprikaFxRate(paprikaTicker(2.17), 'eur')
  assert.ok(rate && rate > 0.9 && rate < 0.94)
  const eur = convertUsdMarket(market, 'eur', rate ?? 0)
  assert.ok(eur)
  assert.equal(eur.currency, 'eur')
  assert.ok(Math.abs(eur.price - market.price * (rate ?? 0)) < 1e-9)
})

test('Zano falls back to CoinPaprika after CoinGecko misses, and retries a 429', async () => {
  resetSignalMarketCache()
  const now = Date.now()
  const hits = new Map<string, number>()
  await withFetch(url => {
    hits.set(url, (hits.get(url) ?? 0) + 1)
    if (hostIs(url, 'api.coingecko.com')) {
      if ((hits.get(url) ?? 0) === 1) return json({ error: 'rate' }, 429)
      return json({ error: 'still down' }, 503)
    }
    if (pathHas(url, '/historical')) return json(paprikaHistory(40, 2.0, now))
    if (hostIs(url, 'api.coinpaprika.com')) return json(paprikaTicker(2.17))
    return json({ error: 'unexpected' }, 500)
  }, async () => {
    const market = await getSignalMarket('usd', 'zano')
    assert.equal(market.ok, true)
    if (market.ok) {
      assert.equal(market.source, 'CoinPaprika')
      assert.ok(market.price > 2)
      assert.equal(market.daily.length >= 30, true)
    }
  })
  assert.ok([...hits.keys()].some(url => pathHas(url, '/coins/zano/market_chart')))
  assert.ok([...hits.values()].some(count => count >= 2))
})

test('Zano EUR converts a USD fallback when the euro feed is down', async () => {
  resetSignalMarketCache()
  const now = Date.now()
  await withFetch(url => {
    if (queryHas(url, 'vs_currency=eur')) return json({ error: 'no eur' }, 500)
    if (hostIs(url, 'api.coingecko.com') && (pathHas(url, '/zano') || queryHas(url, 'ids=zano'))) return json({ error: 'down' }, 503)
    if (pathHas(url, '/historical')) return json(paprikaHistory(40, 2.0, now))
    if (hostIs(url, 'api.coinpaprika.com')) return json(paprikaTicker(2.17))
    if (queryHas(url, 'ids=bitcoin')) return json({ bitcoin: { usd: 45000, eur: 41400, gbp: 35100 } })
    return json({ error: 'unexpected' }, 404)
  }, async () => {
    const market = await getSignalMarket('eur', 'zano')
    assert.equal(market.ok, true)
    if (market.ok) {
      assert.equal(market.currency, 'eur')
      assert.ok(market.price > 1.5 && market.price < 3)
    }
  })
})

test('a failed live fetch keeps the last saved Zano reading', async () => {
  resetSignalMarketCache()
  const now = Date.now()
  await withFetch(url => {
    if (pathHas(url, '/market_chart') && pathHas(url, '/zano')) return json(geckoChart(40, 2.1, now))
    if (pathHas(url, '/coins/markets') && queryHas(url, 'ids=zano')) return json(geckoTicker(2.17))
    if (pathHas(url, '/historical')) return json(paprikaHistory(40, 2.0, now))
    if (hostIs(url, 'api.coinpaprika.com')) return json(paprikaTicker(2.17))
    return json([])
  }, async () => {
    const first = await getSignalMarket('usd', 'zano')
    assert.equal(first.ok, true)
  })
  ageSignalMarketCache(180_000)
  await withFetch(() => json({ error: 'down' }, 503), async () => {
    const stale = await getSignalMarket('usd', 'zano')
    assert.equal(stale.ok, true)
    if (stale.ok) {
      assert.equal(stale.stale, true)
      assert.match(stale.note, /last saved reading/)
    }
  })
})

test('a No data card is private no-store and does not poison the PNG cache', async () => {
  resetSignalMarketCache()
  resetSignalCardCache()
  const path = '/signals/zano/card?currency=usd&timeframe=swing&risk=normal&theme=forest&v=NONE-na-na'
  await withFetch(() => json({ error: 'down' }, 503), async () => {
    const failed = await handleSignalCard(request(path, '203.0.113.40'), 'zano')
    assert.equal(failed.status, 200)
    assert.equal(failed.headers.get('content-type'), 'image/png')
    assert.equal(failed.headers.get('cache-control'), NO_STORE_HEADERS['Cache-Control'])
    assert.equal(failed.headers.get('vercel-cdn-cache-control'), NO_STORE_HEADERS['Vercel-CDN-Cache-Control'])
    assert.match(failed.headers.get('cache-control') ?? '', /private, no-store/)
    const bytes = new Uint8Array(await failed.arrayBuffer())
    assert.equal(bytes[0], 0x89)
    assert.equal(bytes[1], 0x50)
  })

  const now = Date.now()
  await withFetch(url => {
    if (pathHas(url, '/market_chart') && queryHas(url, 'days=365')) return json(geckoChart(80, 2.0, now))
    if (pathHas(url, '/market_chart')) return json(geckoChart(48, 2.1, now))
    if (pathHas(url, '/coins/markets')) return json(geckoTicker(2.17))
    if (pathHas(url, '/historical')) return json(paprikaHistory(40, 2.0, now))
    if (hostIs(url, 'api.coinpaprika.com')) return json(paprikaTicker(2.17))
    if (hostIs(url, 'github.com')) return new Response('<rss></rss>', { status: 200 })
    return json([])
  }, async () => {
    const live = await handleSignalCard(request(path, '203.0.113.41'), 'zano')
    assert.equal(live.status, 200)
    assert.equal(live.headers.get('cache-control'), NO_STORE_HEADERS['Cache-Control'])
    assert.equal(live.headers.get('vercel-cdn-cache-control'), NO_STORE_HEADERS['Vercel-CDN-Cache-Control'])
    const again = await handleSignalCard(request(path, '203.0.113.42'), 'zano')
    assert.equal(again.headers.get('cache-control'), NO_STORE_HEADERS['Cache-Control'])
  })
})

test('Zano keeps CoinGecko when that feed answers, even if CoinPaprika is also up', async () => {
  resetSignalMarketCache()
  const now = Date.now()
  const hits: string[] = []
  await withFetch(url => {
    hits.push(url)
    if (pathHas(url, '/market_chart') && queryHas(url, 'days=365')) return json(geckoChart(80, 2.0, now))
    if (pathHas(url, '/market_chart')) return json(geckoChart(48, 2.1, now))
    if (pathHas(url, '/coins/markets')) return json(geckoTicker(2.17))
    if (pathHas(url, '/historical')) return json(paprikaHistory(40, 9.0, now))
    if (hostIs(url, 'api.coinpaprika.com')) return json(paprikaTicker(9.5))
    return json({ error: 'unexpected' }, 500)
  }, async () => {
    const first = await getSignalMarket('usd', 'zano')
    const second = await getSignalMarket('usd', 'zano')
    assert.equal(first.ok, true)
    assert.equal(second.ok, true)
    if (first.ok && second.ok) {
      assert.equal(first.source, 'CoinGecko')
      assert.equal(second.source, first.source)
      assert.equal(second.price, first.price)
      assert.equal(first.price, 2.17)
      assert.equal(first.change24h, 1.2)
    }
  })
  assert.equal(hits.some(url => hostIs(url, 'api.coinpaprika.com')), false)
})

test('the share card reading matches the market snapshot for Zano, BTC, and XMR', async () => {
  resetSignalMarketCache()
  const now = Date.now()
  await withFetch(url => {
    if (pathHas(url, '/market_chart') && queryHas(url, 'days=365')) return json(geckoChart(220, 100, now))
    if (pathHas(url, '/market_chart')) return json(geckoChart(48, 110, now))
    if (pathHas(url, '/coins/markets')) return json(geckoTicker(102.19))
    if (pathHas(url, '/OHLC')) {
      return json({
        error: [],
        result: {
          XXBTZUSD: Array.from({ length: 80 }, (_, index) => [Math.floor((now - (79 - index) * DAY) / 1000), '100', '101', '99', '100.5', '100.5', '10', 1])
        }
      })
    }
    if (hostIs(url, 'github.com') || pathHas(url, '/feed') || pathHas(url, '/rss')) return new Response('<rss></rss>', { status: 200 })
    return json([])
  }, async () => {
    for (const asset of ['zano', 'btc', 'xmr'] as const) {
      resetSignalMarketCache()
      const market = await getSignalMarket('usd', asset)
      assert.equal(market.ok, true)
      if (!market.ok) continue
      const series = seriesFor(market, 'swing')
      const reading = computeSignal({
        candles: series.candles,
        risk: 'normal',
        timeframe: 'swing',
        change24h: market.change24h,
        change7d: market.change7d,
        stale: market.stale,
        barHours: series.barHours,
        asset
      })
      assert.ok(reading)
      const card = await loadCardModel({ currency: 'usd', timeframe: 'swing', risk: 'normal', theme: 'forest', preview: null }, asset)
      assert.equal(card.signal === 'NONE', false)
      assert.equal(card.priceLabel, formatPrice(market.price, 'usd'))
      assert.equal(card.stamp.endsWith(`-${Math.round(market.price * 100)}`), true)
      assert.equal(reading.price, market.price)
      const again = await getSignalMarket('usd', asset)
      assert.equal(again.ok, true)
      if (again.ok) {
        assert.equal(again.price, market.price)
        assert.equal(again.source, market.source)
      }
    }
  })
})

test('a quoted 0% 24h change yields to the candle move when the quote is empty', () => {
  const now = Date.UTC(2026, 11, 21)
  const daily = Array.from({ length: 40 }, (_, index) => ({
    t: now - (39 - index) * DAY,
    o: 2 + index * 0.01,
    h: 2 + index * 0.01,
    l: 2 + index * 0.01,
    c: 2 + index * 0.01,
    v: 1000
  }))
  const market = assembleMarket({
    currency: 'usd',
    now: now + 3_600_000,
    geckoDaily: null,
    geckoHourly: null,
    ticker: { price: 2.4, change24h: 0, change7d: 0, marketCap: null, volume24h: null, high24h: null, low24h: null },
    krakenDaily: null,
    krakenHourly: null,
    fallbackDaily: daily,
    fallbackSource: 'CoinPaprika'
  })
  assert.ok(market)
  assert.equal(market.source, 'CoinPaprika')
  assert.ok(market.change24h !== null && Math.abs(market.change24h) > 0.1)
})

test('market and card routes share one cached reading instead of a per-instance force-dynamic fetch', () => {
  const market = readFileSync(new URL('../src/lib/signals/market.ts', import.meta.url), 'utf8')
  const upstream = readFileSync(new URL('../src/lib/signals/upstream.ts', import.meta.url), 'utf8')
  const route = readFileSync(new URL('../src/app/api/signals/market/route.ts', import.meta.url), 'utf8')
  const card = readFileSync(new URL('../src/app/signals/[asset]/card/route.tsx', import.meta.url), 'utf8')
  assert.match(market, /unstable_cache/)
  assert.match(market, /signal-market/)
  assert.match(upstream, /next: \{ revalidate: 60 \}/)
  assert.equal(route.includes("dynamic = 'force-dynamic'"), false)
  assert.equal(card.includes("dynamic = 'force-dynamic'"), false)
})

test('Zano BTC is converted from the same USD source as Zano USD', async () => {
  resetSignalMarketCache()
  const now = Date.now()
  await withFetch(url => {
    if (queryHas(url, 'vs_currency=btc')) return json({ error: 'native btc down' }, 503)
    if (pathHas(url, '/market_chart') && queryHas(url, 'days=365')) return json(geckoChart(80, 2.0, now))
    if (pathHas(url, '/market_chart')) return json(geckoChart(48, 2.1, now))
    if (pathHas(url, '/coins/markets')) return json(geckoTicker(2.17))
    if (queryHas(url, 'ids=bitcoin')) return json({ bitcoin: { usd: 45000, eur: 41400, gbp: 35100, btc: 1 } })
    if (pathHas(url, '/historical')) return json(paprikaHistory(40, 9.0, now))
    if (hostIs(url, 'api.coinpaprika.com')) return json(paprikaTicker(9.5))
    return json({ error: 'unexpected' }, 404)
  }, async () => {
    const usd = await getSignalMarket('usd', 'zano')
    const btc = await getSignalMarket('btc', 'zano')
    assert.equal(usd.ok, true)
    assert.equal(btc.ok, true)
    if (usd.ok && btc.ok) {
      assert.equal(usd.source, 'CoinGecko')
      assert.equal(btc.source, usd.source)
      assert.ok(btc.price > 0 && btc.price < 0.001)
    }
  })
})

test('the on-page card renderer draws the posted reading', async () => {
  const { POST } = await import('../src/app/api/signals/card/route.ts')
  const res = await POST(
    new NextRequest('https://www.leprechaunswap.io/api/signals/card', {
      method: 'POST',
      headers: { host: 'www.leprechaunswap.io', 'x-vercel-forwarded-for': '203.0.113.77', 'content-type': 'application/json' },
      body: JSON.stringify({
        asset: 'zano',
        currency: 'usd',
        timeframe: 'swing',
        risk: 'normal',
        theme: 'forest',
        signal: 'SELL',
        score: -41,
        price: 2.05,
        priceLabel: '$2.05',
        change24h: '+3.05%',
        changeUp: true,
        confidence: 54,
        regime: 'Bear trend',
        stale: false,
        spark: [2.1, 2.08, 2.05]
      })
    })
  )
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), NO_STORE_HEADERS['Cache-Control'])
  const bytes = new Uint8Array(await res.arrayBuffer())
  assert.equal(bytes[0], 0x89)
  assert.equal(bytes[1], 0x50)
})

test('every signal card route uses the shared handler', () => {
  const listed = readFileSync(new URL('../src/app/signals/[asset]/card/route.tsx', import.meta.url), 'utf8')
  const xmr = readFileSync(new URL('../src/app/signals/card/route.tsx', import.meta.url), 'utf8')
  const btc = readFileSync(new URL('../src/app/signals/btc/card/route.tsx', import.meta.url), 'utf8')
  assert.match(listed, /handleSignalCard/)
  assert.match(xmr, /handleSignalCard/)
  assert.match(btc, /handleSignalCard/)
})
