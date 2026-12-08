import { TIMEFRAME, type TimeframeId } from '@/lib/signals/profiles'
import type { Candle, SignalMarket } from '@/lib/signals/types'

export function seriesFor(market: SignalMarket, timeframe: TimeframeId): { candles: Candle[]; barHours: number; note: string | null } {
  const profile = TIMEFRAME[timeframe]
  if (profile.barHours === 1) {
    if (market.hourly.length >= 35) return { candles: market.hourly, barHours: 1, note: null }
    return {
      candles: market.daily,
      barHours: 24,
      note: 'Hourly prices were missing, so this scalp reading uses daily bars.'
    }
  }
  return { candles: market.daily, barHours: 24, note: null }
}

export function sliceRange(candles: Candle[], days: number, barHours: number): Candle[] {
  if (!candles.length) return []
  const end = candles[candles.length - 1]?.t ?? 0
  const start = end - days * 86_400_000
  const window = candles.filter(candle => candle.t >= start)
  if (window.length >= 2) return window
  const bars = Math.max(2, Math.round((days * 24) / barHours))
  return candles.slice(-bars)
}
