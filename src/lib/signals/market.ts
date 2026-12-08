import type { Currency } from '@/lib/signals/profiles'
import { assembleMarket, candlesFromCoinGecko, candlesFromKraken, tickerFromCoinGecko, type SpotTicker } from '@/lib/signals/parse'
import type { SignalMarket, SignalPayload } from '@/lib/signals/types'

const FRESH_MS = 120_000
const STALE_MS = 6 * 60 * 60 * 1000

const KRAKEN_PAIRS: Partial<Record<Currency, string>> = {
  usd: 'XMRUSD',
  eur: 'XMREUR',
  btc: 'XMRXBT'
}

type Memory = { at: number; market: SignalMarket }

const memory = new Map<Currency, Memory>()
const inflight = new Map<Currency, Promise<SignalPayload>>()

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

function geckoDailyUrl(currency: Currency): string {
  return `https://api.coingecko.com/api/v3/coins/monero/market_chart?vs_currency=${currency}&days=365&interval=daily`
}

function geckoHourlyUrl(currency: Currency): string {
  return `https://api.coingecko.com/api/v3/coins/monero/market_chart?vs_currency=${currency}&days=7`
}

function geckoTickerUrl(currency: Currency): string {
  return `https://api.coingecko.com/api/v3/coins/markets?vs_currency=${currency}&ids=monero&price_change_percentage=24h,7d`
}

function krakenUrl(pair: string, interval: number): string {
  return `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${interval}`
}

async function load(currency: Currency): Promise<SignalPayload> {
  const pair = KRAKEN_PAIRS[currency]
  const [geckoDailyBody, geckoHourlyBody, tickerBody, krakenDailyBody, krakenHourlyBody] = await Promise.all([
    readJson(geckoDailyUrl(currency)),
    readJson(geckoHourlyUrl(currency)),
    readJson(geckoTickerUrl(currency)),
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
    memory.set(currency, { at: now, market })
    return market
  }

  const saved = memory.get(currency)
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
  if (!pair) failures.push('Kraken has no XMR pair for this currency')
  return {
    ok: false,
    currency,
    error: 'No public price source answered, and there is no saved reading to show.',
    failures
  }
}

export function getSignalMarket(currency: Currency): Promise<SignalPayload> {
  const saved = memory.get(currency)
  if (saved && Date.now() - saved.at < FRESH_MS) return Promise.resolve(saved.market)
  const pending = inflight.get(currency)
  if (pending) return pending
  const job = load(currency).finally(() => inflight.delete(currency))
  inflight.set(currency, job)
  return job
}
