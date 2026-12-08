import { median } from '@/lib/signals/indicators'
import { TIMEFRAME, type RiskId, type TimeframeId } from '@/lib/signals/profiles'
import { computeSignal } from '@/lib/signals/score'
import type { Candle, SignalSide } from '@/lib/signals/types'

export type BacktestResult = {
  horizon: number
  horizonLabel: string
  buys: number
  sells: number
  holds: number
  hits: number
  calls: number
  hitRate: number | null
  medianBuyMove: number | null
  medianSellMove: number | null
  first: number | null
  last: number | null
  smallSample: boolean
}

function medianOrNull(values: number[]): number | null {
  if (!values.length) return null
  return median(values)
}

/**
 * Walks the loaded history and asks what the score would have said on each bar,
 * using only bars up to that point. A hit means the price was higher after a buy
 * call, or lower after a sell call. Holds are not calls. Costs are not included.
 */
export function backtestSignals(input: { candles: Candle[]; risk: RiskId; timeframe: TimeframeId }): BacktestResult {
  const tf = TIMEFRAME[input.timeframe]
  const horizon = tf.horizon
  const candles = input.candles
  let buys = 0
  let sells = 0
  let holds = 0
  let hits = 0
  const buyMoves: number[] = []
  const sellMoves: number[] = []
  let first: number | null = null
  let last: number | null = null

  const start = 35
  const end = candles.length - horizon - 1
  for (let i = start; i <= end; i++) {
    const reading = computeSignal({
      candles: candles.slice(0, i + 1),
      risk: input.risk,
      timeframe: input.timeframe,
      stale: false
    })
    if (!reading) continue
    const side: SignalSide = reading.signal
    if (first === null) first = candles[i]?.t ?? null
    last = candles[i]?.t ?? last
    if (side === 'HOLD') {
      holds += 1
      continue
    }
    const entry = candles[i]?.c
    const future = candles[i + horizon]?.c
    if (!(entry && future)) continue
    const move = (future / entry - 1) * 100
    const hit = side === 'BUY' ? future > entry : future < entry
    if (hit) hits += 1
    if (side === 'BUY') {
      buys += 1
      buyMoves.push(move)
    } else {
      sells += 1
      sellMoves.push(move)
    }
  }

  const calls = buys + sells
  return {
    horizon,
    horizonLabel: tf.horizonLabel,
    buys,
    sells,
    holds,
    hits,
    calls,
    hitRate: calls ? (100 * hits) / calls : null,
    medianBuyMove: medianOrNull(buyMoves),
    medianSellMove: medianOrNull(sellMoves),
    first,
    last,
    smallSample: calls < 12
  }
}
