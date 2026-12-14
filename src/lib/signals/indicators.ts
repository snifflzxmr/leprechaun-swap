/** Shared indicator math. EMAs are seeded with a simple average, RSI and ATR use Wilder smoothing. */

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function average(values: number[]): number {
  if (!values.length) return 0
  let sum = 0
  for (const value of values) sum += value
  return sum / values.length
}

export function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  if (sorted.length % 2) return sorted[mid]
  return (sorted[mid - 1] + sorted[mid]) / 2
}

export function standardDeviation(values: number[]): number {
  if (!values.length) return 0
  const mean = average(values)
  let acc = 0
  for (const value of values) {
    const delta = value - mean
    acc += delta * delta
  }
  return Math.sqrt(acc / values.length)
}

/** SMA-seeded EMA. Slots before the seed are null so early values are not pretended. */
export function ema(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null)
  if (period < 1 || values.length < period) return out
  const k = 2 / (period + 1)
  let prev = average(values.slice(0, period))
  out[period - 1] = prev
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k)
    out[i] = prev
  }
  return out
}

export function sma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null)
  if (period < 1) return out
  let sum = 0
  for (let i = 0; i < values.length; i++) {
    sum += values[i]
    if (i >= period) sum -= values[i - period]
    if (i >= period - 1) out[i] = sum / period
  }
  return out
}

function rsiValue(gain: number, loss: number): number {
  if (gain === 0 && loss === 0) return 50
  if (loss === 0) return 100
  const rs = gain / loss
  return 100 - 100 / (1 + rs)
}

/** Wilder RSI. A flat series is 50, not 100: there were no losses, and no gains either. */
export function rsi(values: number[], period = 14): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null)
  if (period < 1 || values.length < period + 1) return out
  let gain = 0
  let loss = 0
  for (let i = 1; i <= period; i++) {
    const change = values[i] - values[i - 1]
    if (change >= 0) gain += change
    else loss -= change
  }
  gain /= period
  loss /= period
  out[period] = rsiValue(gain, loss)
  for (let i = period + 1; i < values.length; i++) {
    const change = values[i] - values[i - 1]
    const up = change > 0 ? change : 0
    const down = change < 0 ? -change : 0
    gain = (gain * (period - 1) + up) / period
    loss = (loss * (period - 1) + down) / period
    out[i] = rsiValue(gain, loss)
  }
  return out
}

export type MacdPoint = {
  line: number | null
  signal: number | null
  histogram: number | null
}

export function macd(values: number[], fast = 12, slow = 26, signalPeriod = 9): MacdPoint[] {
  const fastEma = ema(values, fast)
  const slowEma = ema(values, slow)
  const line: Array<number | null> = values.map((_, index) => {
    const a = fastEma[index]
    const b = slowEma[index]
    if (a === null || b === null) return null
    return a - b
  })
  const defined: number[] = []
  const definedAt: number[] = []
  line.forEach((value, index) => {
    if (value === null) return
    defined.push(value)
    definedAt.push(index)
  })
  const signal = ema(defined, signalPeriod)
  const out: MacdPoint[] = line.map(value => ({ line: value, signal: null, histogram: null }))
  signal.forEach((value, index) => {
    if (value === null) return
    const at = definedAt[index]
    const macdLine = line[at]
    if (macdLine === null) return
    out[at] = { line: macdLine, signal: value, histogram: macdLine - value }
  })
  return out
}

export function trueRange(prevClose: number, high: number, low: number): number {
  return Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose))
}

export function wilderAtr(candles: { h: number; l: number; c: number }[], period = 14): number | null {
  const series = atrSeries(candles, period)
  for (let i = series.length - 1; i >= 0; i--) {
    const value = series[i]
    if (value !== null) return value
  }
  return null
}

/** Wilder ATR at each bar. Null until `period` true ranges exist. The last value matches `wilderAtr`. */
export function atrSeries(candles: { h: number; l: number; c: number }[], period = 14): Array<number | null> {
  const out: Array<number | null> = Array(candles.length).fill(null)
  if (period < 1 || candles.length < period + 1) return out
  let atr = 0
  for (let i = 1; i <= period; i++) {
    const prev = candles[i - 1]
    if (!prev) return out
    atr += trueRange(prev.c, candles[i].h, candles[i].l)
  }
  atr /= period
  out[period] = atr
  for (let i = period + 1; i < candles.length; i++) {
    const prev = candles[i - 1]
    if (!prev) return out
    atr = (atr * (period - 1) + trueRange(prev.c, candles[i].h, candles[i].l)) / period
    out[i] = atr
  }
  return out
}

export type AdxPoint = {
  adx: number
  plusDI: number
  minusDI: number
}

/**
 * Wilder ADX, +DI, and -DI. The first value is the average of the first `period`
 * DX readings, then Wilder smoothing. Null until that average exists (index 2*period - 1).
 */
export function adx(candles: { h: number; l: number; c: number }[], period = 14): Array<AdxPoint | null> {
  const out: Array<AdxPoint | null> = Array(candles.length).fill(null)
  if (period < 1 || candles.length < period * 2) return out
  let trSmooth = 0
  let plusSmooth = 0
  let minusSmooth = 0
  const dx: number[] = []
  const dxAt: number[] = []
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1]
    const bar = candles[i]
    if (!prev) break
    const up = bar.h - prev.h
    const down = prev.l - bar.l
    const plus = up > down && up > 0 ? up : 0
    const minus = down > up && down > 0 ? down : 0
    const tr = trueRange(prev.c, bar.h, bar.l)
    if (i <= period) {
      trSmooth += tr
      plusSmooth += plus
      minusSmooth += minus
      if (i < period) continue
    } else {
      trSmooth = trSmooth - trSmooth / period + tr
      plusSmooth = plusSmooth - plusSmooth / period + plus
      minusSmooth = minusSmooth - minusSmooth / period + minus
    }
    if (!(trSmooth > 0)) {
      dx.push(0)
      dxAt.push(i)
      continue
    }
    const plusDI = (100 * plusSmooth) / trSmooth
    const minusDI = (100 * minusSmooth) / trSmooth
    const sum = plusDI + minusDI
    const dxValue = sum > 0 ? (100 * Math.abs(plusDI - minusDI)) / sum : 0
    dx.push(dxValue)
    dxAt.push(i)
    if (dx.length < period) continue
    let adxValue: number
    if (dx.length === period) {
      adxValue = average(dx)
    } else {
      const prior = out[dxAt[dx.length - 2] ?? -1]
      if (!prior) continue
      adxValue = (prior.adx * (period - 1) + dxValue) / period
    }
    out[i] = { adx: adxValue, plusDI, minusDI }
  }
  return out
}

/** Close-to-close stand-in used only when high and low are missing. Returned in percent. */
export function closeRangeProxy(closes: number[], period = 14): number {
  const returns: number[] = []
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0) returns.push((closes[i] / closes[i - 1] - 1) * 100)
  }
  const window = returns.slice(-period)
  const width = median(window.map(value => Math.abs(value))) * 1.65 || standardDeviation(window) * 1.2 || 2.2
  return Math.max(1.2, width)
}

/** Percent change from `period` slots before the last value to the last value. */
export function slopePercent(values: number[], period: number): number {
  if (period < 1 || values.length < period + 1) return 0
  const start = values[values.length - period]
  const end = values[values.length - 1]
  if (!start) return 0
  return (end / start - 1) * 100
}

export function percentileRank(value: number, series: number[]): number {
  if (!series.length) return 50
  let atOrBelow = 0
  for (const point of series) if (point <= value) atOrBelow += 1
  return (100 * atOrBelow) / series.length
}

export function percentChange(end: number, start: number): number | null {
  if (!Number.isFinite(end) || !Number.isFinite(start) || start === 0) return null
  return (end / start - 1) * 100
}

export function lastNumber(values: Array<number | null>): number | null {
  for (let i = values.length - 1; i >= 0; i--) {
    const value = values[i]
    if (value !== null && Number.isFinite(value)) return value
  }
  return null
}
