import type { SignalAssetId } from '@/lib/signals/asset'
import { signalAsset } from '@/lib/signals/asset'
import { formatPercent, formatPrice } from '@/lib/signals/format'
import { getSignalMarket } from '@/lib/signals/market'
import { getSignalNews } from '@/lib/signals/news'
import {
  currencyLabel,
  parseCurrency,
  parseRisk,
  parseTimeframe,
  RISK,
  TIMEFRAME,
  type Currency,
  type RiskId,
  type TimeframeId
} from '@/lib/signals/profiles'
import { computeSignal } from '@/lib/signals/score'
import { seriesFor } from '@/lib/signals/series'
import { cardStamp } from '@/lib/signals/share'
import { applyThreat, buildThreat } from '@/lib/signals/threat'
import type { SignalSide } from '@/lib/signals/types'

export { cardStamp } from '@/lib/signals/share'

export type CardTheme = 'forest' | 'plasma'
export type CardPreview = 'buy' | 'sell' | 'hold'

export type CardQuery = {
  currency: Currency
  timeframe: TimeframeId
  risk: RiskId
  theme: CardTheme
  preview: CardPreview | null
}

export type CardModel = {
  theme: CardTheme
  signal: SignalSide | 'NONE'
  scoreLabel: string
  priceLabel: string
  changeLabel: string
  changeUp: boolean | null
  regime: string
  confidenceLabel: string
  setting: string
  stale: boolean
  spark: number[]
  /** Cache key for the public unfurl. Changes when the call, score, or price changes. */
  stamp: string
}

export type CardPalette = {
  bg: string
  wash: string
  ink: string
  muted: string
  gold: string
  line: string
  call: string
  up: string
  down: string
  spark: string
}

const FOREST: CardPalette = {
  bg: '#06110d',
  wash: '#123528',
  ink: '#f4fbf6',
  muted: '#9fbfb0',
  gold: '#f0c85a',
  line: '#245443',
  call: '#f0c85a',
  up: '#3ee6a2',
  down: '#ff6b7a',
  spark: '#f0c85a'
}

const PLASMA: CardPalette = {
  bg: '#100c09',
  wash: '#3a1c0e',
  ink: '#fff6ee',
  muted: '#f0d2c0',
  gold: '#ffb067',
  line: '#6a3a22',
  call: '#ffb067',
  up: '#ffb067',
  down: '#ff8a80',
  spark: '#ff6600'
}

export function cardPalette(theme: CardTheme, signal: CardModel['signal'], asset: SignalAssetId = 'xmr'): CardPalette {
  const baseTheme = theme === 'plasma' ? PLASMA : FOREST
  const spark = theme === 'plasma' ? signalAsset(asset).plasmaSpark : baseTheme.spark
  const base = { ...baseTheme, spark }
  const call = signal === 'BUY' ? base.up : signal === 'SELL' ? base.down : signal === 'HOLD' ? base.gold : base.ink
  return { ...base, call }
}

/** Holdings and cash budget are not read. Only the public reading settings. */
export function parseCardQuery(params: URLSearchParams): CardQuery {
  const previewRaw = params.get('preview')
  const preview = previewRaw === 'buy' || previewRaw === 'sell' || previewRaw === 'hold' ? previewRaw : null
  return {
    currency: parseCurrency(params.get('currency')) ?? 'usd',
    timeframe: parseTimeframe(params.get('timeframe')) ?? 'swing',
    risk: parseRisk(params.get('risk')) ?? 'normal',
    theme: params.get('theme') === 'plasma' ? 'plasma' : 'forest',
    preview
  }
}

export function sparkBars(values: number[], count = 42): number[] {
  const clean = values.filter(value => Number.isFinite(value) && value > 0)
  if (clean.length < 2) return []
  if (clean.length <= count) return clean
  const out: number[] = []
  const step = (clean.length - 1) / (count - 1)
  for (let i = 0; i < count; i++) out.push(clean[Math.round(i * step)]!)
  return out
}

function cardPrice(value: number, currency: Currency): string {
  if (currency === 'btc') return `BTC ${value.toFixed(6)}`
  return formatPrice(value, currency)
}

function wave(kind: CardPreview): number[] {
  return Array.from({ length: 42 }, (_, index) => {
    const t = index / 41
    if (kind === 'buy') return 80 + t * 40 + Math.sin(index / 3) * 2
    if (kind === 'sell') return 140 - t * 48 + Math.sin(index / 4) * 3
    return 100 + Math.sin(index / 2.4) * 4
  })
}

const EXAMPLE_USD: Partial<Record<SignalAssetId, number>> = {
  eth: 1400,
  ltc: 41,
  bch: 420,
  doge: 0.14,
  avax: 18,
  bnb: 430,
  atom: 2.4,
  rune: 0.8,
  xrp: 1.2,
  sol: 140,
  trx: 0.28,
  base: 1400,
  zano: 2.2
}

function examplePrice(asset: SignalAssetId, preview: CardPreview): number {
  if (asset === 'btc') return preview === 'buy' ? 96420 : preview === 'sell' ? 90110 : 94000
  if (asset === 'xmr') return preview === 'buy' ? 312.4 : preview === 'sell' ? 338.5 : 250
  const mid = EXAMPLE_USD[asset] ?? 100
  if (preview === 'buy') return mid * 1.04
  if (preview === 'sell') return mid * 0.96
  return mid
}

export function fixtureCard(preview: CardPreview, theme: CardTheme, asset: SignalAssetId = 'xmr'): CardModel {
  const signal: SignalSide = preview === 'buy' ? 'BUY' : preview === 'sell' ? 'SELL' : 'HOLD'
  const score = preview === 'buy' ? 46 : preview === 'sell' ? -62 : 4
  const price = examplePrice(asset, preview)
  const change = preview === 'buy' ? 4.2 : preview === 'sell' ? -3.8 : 0.4
  return {
    theme,
    signal,
    scoreLabel: String(score),
    priceLabel: cardPrice(price, 'usd'),
    changeLabel: formatPercent(change),
    changeUp: change > 0,
    regime: preview === 'buy' ? 'Bull trend' : preview === 'sell' ? 'Bear trend' : 'Chop / range',
    confidenceLabel: preview === 'hold' ? '34% confidence' : '71% confidence',
    setting: 'Example · USD',
    stale: false,
    spark: wave(preview),
    stamp: cardStamp(signal, score, price)
  }
}

function noneCard(theme: CardTheme, note: string): CardModel {
  return {
    theme,
    signal: 'NONE',
    scoreLabel: '—',
    priceLabel: '—',
    changeLabel: '—',
    changeUp: null,
    regime: note,
    confidenceLabel: 'No confidence figure',
    setting: '',
    stale: false,
    spark: [],
    stamp: 'NONE-na-na'
  }
}

export async function loadCardModel(query: CardQuery, asset: SignalAssetId = 'xmr'): Promise<CardModel> {
  if (query.preview) return fixtureCard(query.preview, query.theme, asset)
  const market = await getSignalMarket(query.currency, asset)
  if (!market.ok) return noneCard(query.theme, 'Price feed unavailable')
  const series = seriesFor(market, query.timeframe)
  const reading = computeSignal({
    candles: series.candles,
    risk: query.risk,
    timeframe: query.timeframe,
    change24h: market.change24h,
    change7d: market.change7d,
    stale: market.stale,
    barHours: series.barHours,
    asset
  })
  if (!reading) return noneCard(query.theme, 'Not enough history')
  const news = await getSignalNews(asset)
  const threat = buildThreat({
    reading,
    news: news.items,
    newsState: news.ok ? 'ready' : 'down',
    stale: market.stale
  })
  const shown = applyThreat(reading, threat)
  const spark = sparkBars(series.candles.map(candle => candle.c))
  return {
    theme: query.theme,
    signal: shown.signal,
    scoreLabel: String(Math.round(shown.score)),
    priceLabel: cardPrice(shown.price, query.currency),
    changeLabel: formatPercent(shown.change24h),
    changeUp: shown.change24h > 0 ? true : shown.change24h < 0 ? false : null,
    regime: shown.regime,
    confidenceLabel: `${Math.round(shown.confidence)}% confidence`,
    setting: `${RISK[query.risk].label} · ${TIMEFRAME[query.timeframe].label} · ${currencyLabel(query.currency)}${market.stale ? ' · stale' : ''}`,
    stale: market.stale,
    spark,
    stamp: cardStamp(shown.signal, shown.score, shown.price)
  }
}

export function cardPath(origin: string, query: CardQuery, stamp: string, asset: SignalAssetId = 'xmr'): string {
  const params = new URLSearchParams({
    currency: query.currency,
    timeframe: query.timeframe,
    risk: query.risk,
    theme: query.theme,
    v: stamp
  })
  return `${origin}${signalAsset(asset).cardPath}?${params.toString()}`
}

export function cardOrigin(headerStore: { get(name: string): string | null }): string {
  const rawHost = headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? ''
  const host = rawHost.split(',')[0]?.trim().toLowerCase() ?? ''
  const proto = (headerStore.get('x-forwarded-proto') ?? 'https').split(',')[0]?.trim()
  const allowed =
    host === 'www.leprechaunswap.io' ||
    host === 'leprechaunswap.io' ||
    host === 'localhost' ||
    host.startsWith('localhost:') ||
    host.startsWith('127.0.0.1') ||
    host.endsWith('.vercel.app')
  if (!allowed || !host) return 'https://www.leprechaunswap.io'
  return `${proto === 'http' ? 'http' : 'https'}://${host}`
}
