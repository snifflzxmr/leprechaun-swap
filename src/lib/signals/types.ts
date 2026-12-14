import type { Currency } from '@/lib/signals/profiles'

export type Candle = {
  /** Unix milliseconds. */
  t: number
  o: number
  h: number
  l: number
  c: number
  v: number | null
}

export type SignalSide = 'BUY' | 'SELL' | 'HOLD'
export type ReasonTone = 'good' | 'bad' | 'warn'

export type Reason = {
  /** Points added to the -100..100 score. Zero means a gate, not a score change. */
  points: number
  label: string
  tone: ReasonTone
  detail: string
}

export type SignalLevels = {
  entry1: number
  entry2: number
  entry3: number
  stop: number
  tp1: number
  tp2: number
  tp3: number
  support: number
  resistance: number
  noChase: number
}

export type ConfidencePart = {
  label: string
  points: number
  detail: string
}

export type SignalReading = {
  price: number
  score: number
  signal: SignalSide
  confidence: number
  confidenceParts: ConfidencePart[]
  regime: string
  reasons: Reason[]
  vol: number
  range: number
  drawdown: number
  atrPct: number
  atrMethod: 'ohlc' | 'close-proxy'
  bandPct: number
  levels: SignalLevels
  rsi: number
  emaFast: number
  emaSlow: number
  baseline: number
  momentum: number
  change24h: number
  change7d: number
  trendSlope: number
  volumeRank: number | null
  historyNote: string | null
  chop: boolean
  /** 14-bar ADX. Null when high and low are missing or the average is not ready. */
  adx: number | null
  /** Call before the confirmation wait. Equal to `signal` when confirmation is one bar. */
  rawSignal: SignalSide
  /** True when ADX is at or above the trend line and the trend filter is on. */
  trending: boolean
  /** True when a trend-versus-range rule can change points or block a call. */
  trendFilter: boolean
}

export type SignalMarket = {
  ok: true
  currency: Currency
  source: string
  note: string
  fetchedAt: number
  stale: boolean
  price: number
  change24h: number | null
  change7d: number | null
  marketCap: number | null
  volume24h: number | null
  high24h: number | null
  low24h: number | null
  ohlc: boolean
  daily: Candle[]
  hourly: Candle[]
}

export type SignalFailure = {
  ok: false
  currency: Currency
  error: string
  failures: string[]
}

export type SignalPayload = SignalMarket | SignalFailure

export type NewsItem = {
  title: string
  link: string
  source: string
  publishedAt: string | null
  summary: string
}

export type NewsPayload = {
  ok: boolean
  stale: boolean
  fetchedAt: number | null
  items: NewsItem[]
  error?: string
}

export function isSignalMarket(value: unknown): value is SignalMarket {
  if (!value || typeof value !== 'object') return false
  const row = value as SignalMarket
  return row.ok === true && typeof row.price === 'number' && Number.isFinite(row.price) && Array.isArray(row.daily)
}
