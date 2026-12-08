export const CURRENCIES = ['usd', 'eur', 'gbp', 'btc'] as const
export type Currency = (typeof CURRENCIES)[number]

export const RISK_IDS = ['conservative', 'normal', 'aggressive'] as const
export type RiskId = (typeof RISK_IDS)[number]

export const TIMEFRAME_IDS = ['scalp', 'swing', 'position'] as const
export type TimeframeId = (typeof TIMEFRAME_IDS)[number]

export const CHART_RANGES = [7, 30, 90, 365] as const
export type ChartRange = (typeof CHART_RANGES)[number]

export type RiskProfile = {
  id: RiskId
  label: string
  buy: number
  sell: number
  stop: number
  tp1: number
  tp2: number
  tp3: number
  /** Share of the cash budget the spot map sets aside. Never above 1. */
  size: number
  maxVol: number
  blurb: string
}

export const RISK: Record<RiskId, RiskProfile> = {
  conservative: {
    id: 'conservative',
    label: 'Conservative',
    buy: 34,
    sell: -34,
    stop: 1.25,
    tp1: 1.35,
    tp2: 2.25,
    tp3: 3.55,
    size: 0.35,
    maxVol: 8.5,
    blurb: 'Needs a stronger score, sets aside less of the cash budget, and draws a tighter invalidation band.'
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    buy: 24,
    sell: -24,
    stop: 1.75,
    tp1: 1.75,
    tp2: 3.1,
    tp3: 4.85,
    size: 0.55,
    maxVol: 10.5,
    blurb: 'Balanced thresholds. The spot map sets aside a bit over half of the cash budget you enter.'
  },
  aggressive: {
    id: 'aggressive',
    label: 'Aggressive',
    buy: 16,
    sell: -16,
    stop: 2.35,
    tp1: 2.2,
    tp2: 4.15,
    tp3: 6.35,
    size: 0.78,
    maxVol: 13,
    blurb: 'A weaker score is enough to leave hold, and the invalidation band sits further from the price.'
  }
}

export type TimeframeProfile = {
  id: TimeframeId
  label: string
  emaFast: number
  emaSlow: number
  lookback: number
  trendWindow: number
  barHours: number
  horizon: number
  horizonLabel: string
  blurb: string
}

export const TIMEFRAME: Record<TimeframeId, TimeframeProfile> = {
  scalp: {
    id: 'scalp',
    label: 'Scalp',
    emaFast: 8,
    emaSlow: 21,
    lookback: 6,
    trendWindow: 18,
    barHours: 1,
    horizon: 12,
    horizonLabel: '12 hours',
    blurb: 'Short averages on recent hourly prices.'
  },
  swing: {
    id: 'swing',
    label: 'Swing',
    emaFast: 20,
    emaSlow: 50,
    lookback: 28,
    trendWindow: 55,
    barHours: 24,
    horizon: 7,
    horizonLabel: '7 days',
    blurb: 'Daily averages over the last few months of bars.'
  },
  position: {
    id: 'position',
    label: 'Position',
    emaFast: 50,
    emaSlow: 120,
    lookback: 90,
    trendWindow: 180,
    barHours: 24,
    horizon: 20,
    horizonLabel: '20 days',
    blurb: 'Slow daily averages. This needs a long price history.'
  }
}

export function parseCurrency(value: string | null | undefined): Currency | null {
  if (value === 'usd' || value === 'eur' || value === 'gbp' || value === 'btc') return value
  return null
}

export function parseRisk(value: string | null | undefined): RiskId | null {
  if (value === 'conservative' || value === 'normal' || value === 'aggressive') return value
  return null
}

export function parseTimeframe(value: string | null | undefined): TimeframeId | null {
  if (value === 'scalp' || value === 'swing' || value === 'position') return value
  return null
}

export function parseRange(value: string | null | undefined): ChartRange | null {
  const n = Number(value)
  if (n === 7 || n === 30 || n === 90 || n === 365) return n
  return null
}

export function currencyLabel(currency: Currency): string {
  if (currency === 'usd') return 'USD'
  if (currency === 'eur') return 'EUR'
  if (currency === 'gbp') return 'GBP'
  return 'BTC'
}
