import type { SignalAssetId } from '@/lib/signals/asset'
import { signalAsset } from '@/lib/signals/asset'
import type { Currency } from '@/lib/signals/profiles'
import { assembleMarket, candlesFromCoinGecko, candlesFromKraken, tickerFromCoinGecko, type SpotTicker } from '@/lib/signals/parse'
import type { SignalMarket, SignalPayload } from '@/lib/signals/types'

const FRESH_MS = 120_000
const STALE_MS = 6 * 60 * 60 * 1000

const SOURCES: Record<SignalAssetId, { geckoId: string; pairs: Partial<Record<Currency, string>> }> = {
  xmr: {
    geckoId: 'monero',
    pairs: { usd: 'XMRUSD', eur: 'XMREUR', btc: 'XMRXBT' }
  },
  btc: {
    geckoId: 'bitcoin',
    pairs: { usd: 'XBTUSD', eur: 'XBTEUR', gbp: 'XBTGBP' }
  }
}

type Memory = { at: number; market: SignalMarket }

const memory = new Map<string, Memory>()
const inflight = new Map<string, Promise<SignalPayload>>()

function cacheKey(asset: SignalAssetId, currency: Currency): string {
  return `${asset}:${currency}`
}

async function readJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/signals' },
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

function geckoDailyUrl(asset: SignalAssetId, currency: Currency): string {
  return `https://api.coingecko.com/api/v3/coins/${SOURCES[asset].geckoId}/market_chart?vs_currency=${currency}&days=365&interval=daily`
}

function geckoHourlyUrl(asset: SignalAssetId, currency: Currency): string {
  return `https://api.coingecko.com/api/v3/coins/${SOURCES[asset].geckoId}/market_chart?vs_currency=${currency}&days=7`
}

function geckoTickerUrl(asset: SignalAssetId, currency: Currency): string {
  return `https://api.coingecko.com/api/v3/coins/markets?vs_currency=${currency}&ids=${SOURCES[asset].geckoId}&price_change_percentage=24h,7d`
}

function krakenUrl(pair: string, interval: number): string {
  return `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${interval}`
}

async function load(asset: SignalAssetId, currency: Currency): Promise<SignalPayload> {
  const pair = SOURCES[asset].pairs[currency]
  const key = cacheKey(asset, currency)
  const [geckoDailyBody, geckoHourlyBody, tickerBody, krakenDailyBody, krakenHourlyBody] = await Promise.all([
    readJson(geckoDailyUrl(asset, currency)),
    readJson(geckoHourlyUrl(asset, currency)),
    readJson(geckoTickerUrl(asset, currency)),
    pair ? readJson(krakenUrl(pair, 1440)) : Promise.resolve(null),
    pair ? readJson(krakenUrl(pair, 60)) : Promise.resolve(null)
  ])

  const geckoDaily = candlesFromCoinGecko(geckoDailyBody, currency)
  const geckoHourly = candlesFromCoinGecko(geckoHourlyBody, currency)
  const ticker: SpotTicker | null = tickerFromCoinGecko(tickerBody)
  const krakenDaily = candlesFromKraken(krakenDailyBody, currency)
  const krakenHourly = candlesFromKraken(krakenHourlyBody, currency)

  const now = Date.now()
  const market = assembleMarket({
    currency,
    now,
    geckoDaily,
    geckoHourly,
    ticker,
    krakenDaily,
    krakenHourly
  })
  if (market) {
    memory.set(key, { at: now, market })
    return market
  }

  const saved = memory.get(key)
  if (saved && now - saved.at < STALE_MS) {
    return {
      ...saved.market,
      stale: true,
      note: `Live sources did not answer. Showing the last saved reading from ${new Date(saved.market.fetchedAt).toISOString().replace('T', ' ').slice(0, 16)} UTC. ${saved.market.note}`
    }
  }

  const failures: string[] = []
  if (!geckoDaily) failures.push('CoinGecko')
  if (pair && !krakenDaily) failures.push('Kraken')
  if (!pair) failures.push(signalAsset(asset).krakenMiss)
  return {
    ok: false,
    currency,
    error: 'No public price source answered, and there is no saved reading to show.',
    failures
  }
}

export function getSignalMarket(currency: Currency, asset: SignalAssetId = 'xmr'): Promise<SignalPayload> {
  const key = cacheKey(asset, currency)
  const saved = memory.get(key)
  if (saved && Date.now() - saved.at < FRESH_MS) return Promise.resolve(saved.market)
  const pending = inflight.get(key)
  if (pending) return pending
  const job = load(asset, currency).finally(() => inflight.delete(key))
  inflight.set(key, job)
  return job
}
