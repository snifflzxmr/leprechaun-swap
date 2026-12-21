import { SIGNAL_ASSET_IDS, pricedAsset, signalAsset, type SignalAssetId } from '@/lib/signals/asset'
import { hasHitRate } from '@/lib/signals/calibration'
import { formatPrice } from '@/lib/signals/format'
import { assembleMarket, candlesFromCoinGecko, candlesFromKraken, candlesFromPaprika, tickerFromCoinGecko, tickerFromPaprika, type SpotTicker } from '@/lib/signals/parse'
import { paprikaIdFor } from '@/lib/signals/market'
import { paprikaDailyStart, readSignalJson } from '@/lib/signals/upstream'
import { computeSignal } from '@/lib/signals/score'
import { seriesFor } from '@/lib/signals/series'
import type { SignalMarket } from '@/lib/signals/types'

export type BoardRow = {
  id: SignalAssetId
  ticker: string
  name: string
  href: string
  signal: string
  score: string
  confidence: string
  price: string
  hitRate: boolean
  error: string | null
}

const FRESH_MS = 10 * 60 * 1000
const STALE_MS = 6 * 60 * 60 * 1000

let memory: { at: number; rows: BoardRow[] } | null = null
let inflight: Promise<BoardRow[]> | null = null

let active = 0
const waiters: (() => void)[] = []

function occupy(): Promise<() => void> {
  return new Promise(resolve => {
    const take = () => {
      active += 1
      resolve(() => {
        active -= 1
        const next = waiters.shift()
        if (next) next()
      })
    }
    if (active < 2) take()
    else waiters.push(take)
  })
}

async function limited<T>(job: () => Promise<T>): Promise<T> {
  const release = await occupy()
  try {
    return await job()
  } finally {
    await new Promise(resolve => setTimeout(resolve, 200))
    release()
  }
}

async function readJson(url: string): Promise<unknown | null> {
  return readSignalJson(url)
}

function tickersById(data: unknown): Map<string, SpotTicker> {
  const out = new Map<string, SpotTicker>()
  if (!Array.isArray(data)) return out
  for (const row of data) {
    if (!row || typeof row !== 'object' || !('id' in row)) continue
    const id = (row as { id?: unknown }).id
    if (typeof id !== 'string') continue
    const ticker = tickerFromCoinGecko([row])
    if (ticker) out.set(id, ticker)
  }
  return out
}

async function loadMarket(id: SignalAssetId, tickers: Map<string, SpotTicker>): Promise<SignalMarket | null> {
  const asset = signalAsset(id)
  const pair = asset.pairs.usd
  const dailyUrl = `https://api.coingecko.com/api/v3/coins/${asset.geckoId}/market_chart?vs_currency=usd&days=365&interval=daily`
  const krakenUrl = pair ? `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=1440` : ''
  const [dailyBody, krakenBody] = await Promise.all([
    limited(() => readJson(dailyUrl)),
    krakenUrl ? limited(() => readJson(krakenUrl)) : Promise.resolve(null)
  ])
  const assembled = assembleMarket({
    currency: 'usd',
    now: Date.now(),
    geckoDaily: candlesFromCoinGecko(dailyBody, 'usd'),
    geckoHourly: null,
    ticker: tickers.get(asset.geckoId) ?? null,
    krakenDaily: candlesFromKraken(krakenBody, 'usd'),
    krakenHourly: null
  })
  if (assembled) return assembled
  const paprikaId = paprikaIdFor(id)
  const [paprikaDailyBody, paprikaTickerBody] = await Promise.all([
    limited(() => readJson(`https://api.coinpaprika.com/v1/tickers/${paprikaId}/historical?start=${paprikaDailyStart()}&interval=1d`)),
    limited(() => readJson(`https://api.coinpaprika.com/v1/tickers/${paprikaId}?quotes=USD,EUR,GBP,BTC`))
  ])
  return assembleMarket({
    currency: 'usd',
    now: Date.now(),
    geckoDaily: null,
    geckoHourly: null,
    ticker: tickers.get(asset.geckoId) ?? tickerFromPaprika(paprikaTickerBody, 'usd'),
    krakenDaily: null,
    krakenHourly: null,
    fallbackDaily: candlesFromPaprika(paprikaDailyBody, 'usd'),
    fallbackSource: 'CoinPaprika'
  })
}

function rowFrom(id: SignalAssetId, market: SignalMarket | null, error: string | null): BoardRow {
  const asset = signalAsset(id)
  const blank: BoardRow = {
    id,
    ticker: id === 'base' ? 'Base' : asset.ticker,
    name: asset.name,
    href: asset.pagePath,
    signal: '—',
    score: '—',
    confidence: '—',
    price: '—',
    hitRate: hasHitRate(id),
    error
  }
  if (!market) return blank
  const series = seriesFor(market, 'swing')
  const reading = computeSignal({
    candles: series.candles,
    risk: 'normal',
    timeframe: 'swing',
    change24h: market.change24h,
    change7d: market.change7d,
    stale: market.stale,
    barHours: series.barHours,
    asset: id
  })
  if (!reading) return { ...blank, error: 'Not enough history for a score.' }
  return {
    ...blank,
    signal: reading.signal,
    score: String(Math.round(reading.score)),
    confidence: `${Math.round(reading.confidence)}%`,
    price: formatPrice(reading.price, 'usd'),
    error: market.stale ? 'Stale reading' : null
  }
}

async function load(): Promise<BoardRow[]> {
  const priced = [...new Set(SIGNAL_ASSET_IDS.map(pricedAsset))]
  const ids = priced.map(id => signalAsset(id).geckoId).join(',')
  const tickerBody = await limited(() => readJson(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&price_change_percentage=24h,7d`))
  const tickers = tickersById(tickerBody)
  const markets = new Map<SignalAssetId, SignalMarket | null>()
  await Promise.all(
    priced.map(async id => {
      markets.set(id, await loadMarket(id, tickers))
    })
  )
  return SIGNAL_ASSET_IDS.map(id => {
    const market = markets.get(pricedAsset(id)) ?? null
    const error = market ? null : 'No public price source answered.'
    return rowFrom(id, market, error)
  })
}

/** Swing/normal USD readings for every coin. One shared fetch, reused for ten minutes. */
export function getSignalBoard(): Promise<BoardRow[]> {
  if (memory && Date.now() - memory.at < FRESH_MS) return Promise.resolve(memory.rows)
  if (inflight) return inflight
  inflight = load()
    .then(rows => {
      const any = rows.some(row => row.signal !== '—')
      if (any) memory = { at: Date.now(), rows }
      else if (memory && Date.now() - memory.at < STALE_MS) return memory.rows
      return rows
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}
