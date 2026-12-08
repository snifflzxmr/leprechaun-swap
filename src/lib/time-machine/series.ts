import type { DailyPrice } from '@/lib/time-machine/parse'

export type PriceSource = 'coingecko' | 'kraken' | 'bitfinex' | 'coinbase'

export type PriceSeries = {
  source: PriceSource
  label: string
  limitedWindow: boolean
  windowNote: string | null
  stale: boolean
  fetchedAt: string
  points: DailyPrice[]
  firstDate: string
  lastDate: string
}

const RANK: Record<PriceSource, number> = {
  coingecko: 0,
  kraken: 1,
  bitfinex: 2,
  coinbase: 3
}

export const SOURCE_META: Record<PriceSource, { label: string; limitedWindow: boolean; windowNote: string | null }> = {
  coingecko: {
    label: 'CoinGecko public daily USD',
    limitedWindow: true,
    windowNote: "CoinGecko's public API returns about 365 daily prices."
  },
  kraken: {
    label: 'Kraken public daily close',
    limitedWindow: true,
    windowNote: "Kraken's public OHLC returns about 720 daily candles."
  },
  bitfinex: {
    label: 'Bitfinex public daily close',
    limitedWindow: false,
    windowNote: null
  },
  coinbase: {
    label: 'Coinbase Exchange public daily close',
    limitedWindow: false,
    windowNote: null
  }
}

export function seriesFrom(source: PriceSource, points: DailyPrice[], fetchedAt: string, stale = false): PriceSeries | null {
  if (points.length < 2) return null
  const ordered = [...points].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const meta = SOURCE_META[source]
  return {
    source,
    label: meta.label,
    limitedWindow: meta.limitedWindow,
    windowNote: meta.windowNote,
    stale,
    fetchedAt,
    points: ordered,
    firstDate: ordered[0].date,
    lastDate: ordered[ordered.length - 1].date
  }
}

/**
 * One source for the whole path. CoinGecko, then Kraken, when that source
 * actually contains the start date. A longer public candle history is used
 * only when those two do not reach the date. Sources are never spliced.
 */
export function chooseSeries(series: PriceSeries[], date: string): PriceSeries | null {
  const covering = series.filter(item => item.firstDate <= date && item.lastDate >= date)
  covering.sort((a, b) => RANK[a.source] - RANK[b.source])
  return covering[0] ?? null
}
