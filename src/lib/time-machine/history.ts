import type { TimeAsset } from '@/lib/time-machine/assets'
import { pricesFromBitfinex, pricesFromCoinbase, pricesFromCoinGecko, pricesFromKraken, type DailyPrice } from '@/lib/time-machine/parse'
import { chooseSeries, seriesFrom, type PriceSeries, type PriceSource } from '@/lib/time-machine/series'

// Server-side daily USD history. The browser never calls these hosts.
// CoinGecko's public API only returns about 365 days, and Kraken's public
// OHLC about 720 daily candles — the same feeds /signals uses. Older dates
// come from Bitfinex or Coinbase Exchange public candles, and the page names
// whichever source the numbers actually came from. Nothing here is logged.

const FRESH_MS = 6 * 60 * 60 * 1000
const STALE_MS = 7 * 24 * 60 * 60 * 1000
const COINBASE_WINDOW_MS = 280 * 86_400_000
const COINBASE_ORIGIN = Date.UTC(2017, 0, 1)

type Memory = { at: number; series: PriceSeries[]; longFetched: boolean }

const memory = new Map<string, Memory>()
const inflight = new Map<string, Promise<PriceSeries[]>>()

async function readJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/time-machine' },
      cache: 'no-store',
      redirect: 'manual',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000)
    })
    if (!res.ok || (res.status >= 300 && res.status < 400)) return null
    return (await res.json()) as unknown
  } catch {
    return null
  }
}

function safeId(value: string, pattern: RegExp): string | null {
  return pattern.test(value) ? value : null
}

async function fromCoinGecko(id: string): Promise<DailyPrice[] | null> {
  const coin = safeId(id, /^[a-z0-9-]+$/)
  if (!coin) return null
  const body = await readJson(`https://api.coingecko.com/api/v3/coins/${coin}/market_chart?vs_currency=usd&days=365&interval=daily`)
  return pricesFromCoinGecko(body)
}

async function fromKraken(pair: string): Promise<DailyPrice[] | null> {
  const symbol = safeId(pair, /^[A-Z0-9]+$/)
  if (!symbol) return null
  const body = await readJson(`https://api.kraken.com/0/public/OHLC?pair=${symbol}&interval=1440`)
  return pricesFromKraken(body)
}

async function fromBitfinex(symbol: string): Promise<DailyPrice[] | null> {
  const pair = safeId(symbol, /^t[A-Z0-9:]+$/)
  if (!pair) return null
  const body = await readJson(`https://api-pub.bitfinex.com/v2/candles/trade:1D:${pair}/hist?limit=10000&sort=1`)
  return pricesFromBitfinex(body)
}

async function fromCoinbase(product: string): Promise<DailyPrice[] | null> {
  const pair = safeId(product, /^[A-Z0-9-]+$/)
  if (!pair) return null
  const now = Date.now()
  const windows: { start: number; end: number }[] = []
  for (let cursor = COINBASE_ORIGIN; cursor < now; cursor += COINBASE_WINDOW_MS) {
    windows.push({ start: cursor, end: Math.min(now, cursor + COINBASE_WINDOW_MS) })
  }
  const merged: DailyPrice[] = []
  let sawResponse = false
  for (let i = 0; i < windows.length; i += 4) {
    const batch = windows.slice(i, i + 4)
    const rows = await Promise.all(
      batch.map(async window => {
        const start = new Date(window.start).toISOString()
        const end = new Date(window.end).toISOString()
        const body = await readJson(
          `https://api.exchange.coinbase.com/products/${pair}/candles?granularity=86400&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
        )
        return pricesFromCoinbase(body)
      })
    )
    for (const row of rows) {
      if (!row) continue
      sawResponse = true
      merged.push(...row)
    }
  }
  return sawResponse ? merged : null
}

function stamp(source: PriceSource, points: DailyPrice[] | null, fetchedAt: string): PriceSeries | null {
  if (!points) return null
  return seriesFrom(source, points, fetchedAt)
}

async function load(asset: TimeAsset, date: string): Promise<PriceSeries[]> {
  const [gecko, kraken] = await Promise.all([
    fromCoinGecko(asset.coingeckoId),
    asset.krakenPair ? fromKraken(asset.krakenPair) : Promise.resolve(null)
  ])
  const fetchedAt = new Date().toISOString()
  const series = [stamp('coingecko', gecko, fetchedAt), stamp('kraken', kraken, fetchedAt)].filter((item): item is PriceSeries => !!item)
  let longFetched = false
  if (!chooseSeries(series, date)) {
    longFetched = true
    const bitfinex = asset.bitfinexSymbol ? stamp('bitfinex', await fromBitfinex(asset.bitfinexSymbol), new Date().toISOString()) : null
    if (bitfinex) series.push(bitfinex)
    const covered = chooseSeries(series, date)
    if (!covered && asset.coinbaseProduct) {
      const coinbase = stamp('coinbase', await fromCoinbase(asset.coinbaseProduct), new Date().toISOString())
      if (coinbase) series.push(coinbase)
    }
  }
  if (series.length) memory.set(asset.ticker, { at: Date.now(), series, longFetched })
  return series
}

export async function getAssetSeries(asset: TimeAsset, date: string): Promise<PriceSeries[]> {
  const saved = memory.get(asset.ticker)
  const fresh = !!saved && Date.now() - saved.at < FRESH_MS
  if (fresh && saved && (saved.longFetched || chooseSeries(saved.series, date))) return saved.series
  const key = `${asset.ticker}:${date}`
  const pending = inflight.get(key)
  if (pending) return pending
  const job = load(asset, date)
    .then(series => {
      if (series.length && (memory.get(asset.ticker)?.longFetched || chooseSeries(series, date))) return series
      const stale = memory.get(asset.ticker)
      if (stale && Date.now() - stale.at < STALE_MS && chooseSeries(stale.series, date)) {
        return stale.series.map(item => ({ ...item, stale: true }))
      }
      return series
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, job)
  return job
}

export function seriesForDate(series: PriceSeries[], date: string): PriceSeries | null {
  return chooseSeries(series, date)
}
