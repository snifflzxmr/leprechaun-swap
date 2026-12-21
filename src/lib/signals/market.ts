import type { SignalAssetId } from '@/lib/signals/asset'
import { pricedAsset, signalAsset } from '@/lib/signals/asset'
import type { Currency } from '@/lib/signals/profiles'
import {
  assembleMarket,
  candlesFromCoinGecko,
  candlesFromKraken,
  candlesFromPaprika,
  convertUsdMarket,
  paprikaFxRate,
  tickerFromCoinGecko,
  tickerFromPaprika,
  type SpotTicker
} from '@/lib/signals/parse'
import type { SignalMarket, SignalPayload } from '@/lib/signals/types'
import { paprikaDailyStart, readSignalJson } from '@/lib/signals/upstream'

const FRESH_MS = 60_000
const STALE_MS = 6 * 60 * 60 * 1000
const SHARED_REVALIDATE_S = 60

type Memory = { at: number; market: SignalMarket }

const PAPRIKA_ID: Record<SignalAssetId, string> = {
  xmr: 'xmr-monero',
  zano: 'zano-zano',
  btc: 'btc-bitcoin',
  eth: 'eth-ethereum',
  ltc: 'ltc-litecoin',
  bch: 'bch-bitcoin-cash',
  doge: 'doge-dogecoin',
  avax: 'avax-avalanche',
  bnb: 'bnb-binance-coin',
  atom: 'atom-cosmos',
  rune: 'rune-thorchain',
  xrp: 'xrp-xrp',
  sol: 'sol-solana',
  trx: 'trx-tron',
  base: 'eth-ethereum'
}

function sourceFor(asset: SignalAssetId): { id: SignalAssetId; geckoId: string; paprikaId: string; pairs: Partial<Record<Currency, string>> } {
  const id = pricedAsset(asset)
  const row = signalAsset(id)
  return { id, geckoId: row.geckoId, paprikaId: PAPRIKA_ID[id], pairs: row.pairs }
}

const memory = new Map<string, Memory>()
const inflight = new Map<string, Promise<SignalPayload>>()

function cacheKey(asset: SignalAssetId, currency: Currency): string {
  return `${pricedAsset(asset)}:${currency}`
}

function geckoDailyUrl(asset: SignalAssetId, currency: Currency): string {
  return `https://api.coingecko.com/api/v3/coins/${sourceFor(asset).geckoId}/market_chart?vs_currency=${currency}&days=365&interval=daily`
}

function geckoHourlyUrl(asset: SignalAssetId, currency: Currency): string {
  return `https://api.coingecko.com/api/v3/coins/${sourceFor(asset).geckoId}/market_chart?vs_currency=${currency}&days=7`
}

function geckoTickerUrl(asset: SignalAssetId, currency: Currency): string {
  return `https://api.coingecko.com/api/v3/coins/markets?vs_currency=${currency}&ids=${sourceFor(asset).geckoId}&price_change_percentage=24h,7d`
}

function krakenUrl(pair: string, interval: number): string {
  return `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${interval}`
}

function paprikaTickerUrl(asset: SignalAssetId): string {
  return `https://api.coinpaprika.com/v1/tickers/${sourceFor(asset).paprikaId}?quotes=USD,EUR,GBP,BTC`
}

function paprikaDailyUrl(asset: SignalAssetId): string {
  return `https://api.coinpaprika.com/v1/tickers/${sourceFor(asset).paprikaId}/historical?start=${paprikaDailyStart()}&interval=1d`
}

function bitcoinFxUrl(): string {
  return 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd,eur,gbp,btc'
}

async function paprikaHistory(asset: SignalAssetId): Promise<{ daily: ReturnType<typeof candlesFromPaprika>; tickerBody: unknown | null }> {
  const [dailyBody, tickerBody] = await Promise.all([readSignalJson(paprikaDailyUrl(asset)), readSignalJson(paprikaTickerUrl(asset))])
  return { daily: candlesFromPaprika(dailyBody, 'usd'), tickerBody }
}

function bitcoinFxRate(body: unknown, currency: Currency): number | null {
  if (currency === 'usd') return 1
  if (!body || typeof body !== 'object') return null
  const bitcoin = (body as { bitcoin?: Record<string, unknown> }).bitcoin
  if (!bitcoin) return null
  const usd = typeof bitcoin.usd === 'number' ? bitcoin.usd : null
  if (currency === 'btc') return usd && usd > 0 ? 1 / usd : null
  const quote = typeof bitcoin[currency] === 'number' ? (bitcoin[currency] as number) : null
  if (!usd || !quote || !(usd > 0) || !(quote > 0)) return null
  return quote / usd
}

async function fxRate(asset: SignalAssetId, currency: Currency, paprikaTicker: unknown | null): Promise<number | null> {
  if (currency === 'usd') return 1
  const fromPaprika = paprikaFxRate(paprikaTicker, currency) ?? paprikaFxRate(await readSignalJson(paprikaTickerUrl(asset)), currency)
  if (fromPaprika) return fromPaprika
  return bitcoinFxRate(await readSignalJson(bitcoinFxUrl()), currency)
}

async function convertFromUsd(asset: SignalAssetId, currency: Currency, paprikaTicker: unknown | null): Promise<SignalMarket | null> {
  if (currency === 'usd') return null
  const usd = await getSignalMarket('usd', asset)
  if (!usd.ok) return null
  const rate = await fxRate(asset, currency, paprikaTicker)
  if (!rate) return null
  return convertUsdMarket(usd, currency, rate)
}

async function load(asset: SignalAssetId, currency: Currency): Promise<SignalPayload> {
  const pair = sourceFor(asset).pairs[currency]
  const key = cacheKey(asset, currency)
  const [geckoDailyBody, geckoHourlyBody, tickerBody, krakenDailyBody, krakenHourlyBody] = await Promise.all([
    readSignalJson(geckoDailyUrl(asset, currency)),
    readSignalJson(geckoHourlyUrl(asset, currency)),
    readSignalJson(geckoTickerUrl(asset, currency)),
    pair ? readSignalJson(krakenUrl(pair, 1440)) : Promise.resolve(null),
    pair ? readSignalJson(krakenUrl(pair, 60)) : Promise.resolve(null)
  ])

  const geckoDaily = candlesFromCoinGecko(geckoDailyBody, currency)
  const geckoHourly = candlesFromCoinGecko(geckoHourlyBody, currency)
  const ticker: SpotTicker | null = tickerFromCoinGecko(tickerBody)
  const krakenDaily = candlesFromKraken(krakenDailyBody, currency)
  const krakenHourly = candlesFromKraken(krakenHourlyBody, currency)
  let paprikaDailyUsd: ReturnType<typeof candlesFromPaprika> = null
  let paprikaQuotes: unknown | null = null

  const now = Date.now()
  // CoinGecko first, then Kraken. CoinPaprika is only a fallback, never a mixed spot overlay.
  let market = assembleMarket({
    currency,
    now,
    geckoDaily,
    geckoHourly,
    ticker,
    krakenDaily,
    krakenHourly
  })

  if (!market) {
    if (!paprikaDailyUsd) {
      const paprika = await paprikaHistory(asset)
      paprikaDailyUsd = paprika.daily
      paprikaQuotes = paprika.tickerBody
    }
    if (paprikaDailyUsd) {
      const usd = assembleMarket({
        currency: 'usd',
        now,
        geckoDaily: null,
        geckoHourly: null,
        ticker: tickerFromPaprika(paprikaQuotes, 'usd'),
        krakenDaily: null,
        krakenHourly: null,
        fallbackDaily: paprikaDailyUsd,
        fallbackSource: 'CoinPaprika'
      })
      if (usd && currency === 'usd') market = usd
      else if (usd) {
        const rate = await fxRate(asset, currency, paprikaQuotes)
        market = rate ? convertUsdMarket(usd, currency, rate) : null
      }
    }
  }

  if (!market && currency !== 'usd') {
    market = await convertFromUsd(asset, currency, paprikaQuotes)
  }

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
  if (!paprikaDailyUsd) failures.push('CoinPaprika')
  return {
    ok: false,
    currency,
    error: 'No public price source answered, and there is no saved reading to show.',
    failures
  }
}

async function readSharedMarket(asset: SignalAssetId, currency: Currency): Promise<SignalMarket | null | 'local'> {
  try {
    const { unstable_cache } = await import('next/cache')
    return await unstable_cache(
      async () => {
        const result = await load(asset, currency)
        if (!result.ok) throw new Error('signal-market-miss')
        return result
      },
      ['signal-market', 'v2', pricedAsset(asset), currency],
      { revalidate: SHARED_REVALIDATE_S }
    )()
  } catch (error) {
    if (error instanceof Error && error.message === 'signal-market-miss') return null
    return 'local'
  }
}

async function loadLocal(currency: Currency, asset: SignalAssetId): Promise<SignalPayload> {
  const key = cacheKey(asset, currency)
  const saved = memory.get(key)
  if (saved && Date.now() - saved.at < FRESH_MS) return saved.market
  const pending = inflight.get(key)
  if (pending) return pending
  const job = load(asset, currency).finally(() => inflight.delete(key))
  inflight.set(key, job)
  return job
}

async function marketFromUsd(asset: SignalAssetId, currency: Currency): Promise<SignalMarket | null> {
  if (currency === 'usd') return null
  const usd = await getSignalMarket('usd', asset)
  if (!usd.ok) return null
  const paprika = usd.source.includes('CoinPaprika') ? await readSignalJson(paprikaTickerUrl(asset)) : null
  const geckoFx = usd.source.includes('CoinPaprika') ? null : bitcoinFxRate(await readSignalJson(bitcoinFxUrl()), currency)
  const rate = geckoFx ?? (await fxRate(asset, currency, paprika))
  if (!rate) return null
  const converted = convertUsdMarket(usd, currency, rate)
  if (!converted) return null
  return { ...converted, source: usd.source, stale: usd.stale, fetchedAt: usd.fetchedAt }
}

export async function getSignalMarket(currency: Currency, asset: SignalAssetId = 'xmr'): Promise<SignalPayload> {
  if (currency !== 'usd') {
    const converted = await marketFromUsd(asset, currency)
    if (converted) {
      memory.set(cacheKey(asset, currency), { at: Date.now(), market: converted })
      return converted
    }
  }
  const key = cacheKey(asset, currency)
  const shared = await readSharedMarket(asset, currency)
  if (shared && shared !== 'local') {
    memory.set(key, { at: Date.now(), market: shared })
    return shared
  }
  if (shared === 'local') return loadLocal(currency, asset)
  const saved = memory.get(key)
  if (saved && Date.now() - saved.at < STALE_MS) {
    return {
      ...saved.market,
      stale: true,
      note: `Live sources did not answer. Showing the last saved reading from ${new Date(saved.market.fetchedAt).toISOString().replace('T', ' ').slice(0, 16)} UTC. ${saved.market.note}`
    }
  }
  return load(asset, currency)
}

/** Test helper. Production traffic never needs to drop a still-fresh reading. */
export function resetSignalMarketCache(): void {
  memory.clear()
  inflight.clear()
}

/** Test helper. Ages every saved reading so the next call refetches and can fall back to it. */
export function ageSignalMarketCache(ms: number): void {
  for (const [key, row] of memory) memory.set(key, { at: row.at - ms, market: row.market })
}

export function paprikaIdFor(asset: SignalAssetId): string {
  return sourceFor(asset).paprikaId
}
