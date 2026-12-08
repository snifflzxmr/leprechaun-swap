import {
  clamp,
  closeRangeProxy,
  ema,
  lastNumber,
  macd,
  percentChange,
  percentileRank,
  rsi,
  slopePercent,
  sma,
  standardDeviation,
  wilderAtr
} from '@/lib/signals/indicators'
import { RISK, TIMEFRAME, type RiskId, type TimeframeId } from '@/lib/signals/profiles'
import type { Candle, ConfidencePart, Reason, SignalReading, SignalSide } from '@/lib/signals/types'

const MIN_BARS = 35

function toneFor(points: number): Reason['tone'] {
  if (points > 0) return 'good'
  if (points < 0) return 'bad'
  return 'warn'
}

function add(reasons: Reason[], points: number, label: string, detail: string, tone?: Reason['tone']) {
  const value = Number.isFinite(points) ? points : 0
  reasons.push({ points: value, label, detail, tone: tone ?? toneFor(value) })
}

function scoreOf(reasons: Reason[]): number {
  const sum = reasons.reduce((total, reason) => total + reason.points, 0)
  return clamp(sum, -100, 100)
}

function derivedChange(closes: number[], bars: number): number | null {
  if (closes.length < bars + 1) return null
  return percentChange(closes[closes.length - 1], closes[closes.length - 1 - bars])
}

function volumeView(volumes: Array<number | null>): { rank: number | null; thin: boolean } {
  const series = volumes.filter((value): value is number => value !== null && value > 0)
  if (series.length < 5) return { rank: null, thin: false }
  const window = series.slice(-90)
  const span = Math.max(...window) - Math.min(...window)
  if (!(span > 0)) return { rank: null, thin: false }
  const recent = window.slice(-3)
  const recentAvg = recent.reduce((sum, value) => sum + value, 0) / recent.length
  const baseWindow = series.slice(-30)
  const base = baseWindow.reduce((sum, value) => sum + value, 0) / baseWindow.length
  return { rank: percentileRank(recentAvg, window), thin: recentAvg < base * 0.55 }
}

function hasOhlc(candles: Candle[]): boolean {
  return candles.some(candle => candle.h > candle.l && candle.h >= candle.c && candle.l <= candle.c && candle.h - candle.l > candle.c * 1e-8)
}

export function computeSignal(input: {
  candles: Candle[]
  risk: RiskId
  timeframe: TimeframeId
  change24h?: number | null
  change7d?: number | null
  stale?: boolean
  /** Hours each candle represents. Defaults to the timeframe. A scalp fallback on daily bars passes 24. */
  barHours?: number
}): SignalReading | null {
  const candles = input.candles.filter(candle => Number.isFinite(candle.c) && candle.c > 0 && Number.isFinite(candle.t))
  if (candles.length < MIN_BARS) return null

  const risk = RISK[input.risk]
  const tf = TIMEFRAME[input.timeframe]
  const closes = candles.map(candle => candle.c)
  const last = closes[closes.length - 1]
  if (!(last > 0)) return null

  const fastPeriod = Math.min(tf.emaFast, closes.length)
  const slowPeriod = Math.min(tf.emaSlow, closes.length)
  const fast = ema(closes, fastPeriod)
  const slow = ema(closes, slowPeriod)
  const emaFast = lastNumber(fast)
  const emaSlow = lastNumber(slow)
  if (emaFast === null || emaSlow === null || !(emaSlow > 0)) return null

  const baselinePeriod = Math.min(200, closes.length)
  const baseline = lastNumber(sma(closes, baselinePeriod))
  if (baseline === null || !(baseline > 0)) return null

  const slowSeries = slow.filter((value): value is number => value !== null)
  const trendSlope = slopePercent(slowSeries, Math.min(tf.trendWindow, Math.max(1, slowSeries.length - 1)))
  const rsiSeries = rsi(closes, 14)
  const rsiNow = lastNumber(rsiSeries) ?? 50
  const macdSeries = macd(closes)
  const macdNow = [...macdSeries].reverse().find(point => point.histogram !== null) ?? macdSeries[macdSeries.length - 1]
  const macdHist = macdNow?.histogram ?? 0
  const macdPct = (macdHist / last) * 100

  const look = Math.min(tf.lookback, closes.length - 1)
  const momentum = percentChange(last, closes[closes.length - 1 - look]) ?? 0
  const barHours = input.barHours ?? tf.barHours
  const bars24 = Math.max(1, Math.round(24 / barHours))
  const bars7 = Math.max(1, Math.round((24 * 7) / barHours))
  const change24h = input.change24h ?? derivedChange(closes, bars24) ?? 0
  const change7d = input.change7d ?? derivedChange(closes, bars7) ?? momentum

  const returns: number[] = []
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0) returns.push((closes[i] / closes[i - 1] - 1) * 100)
  }
  const vol = standardDeviation(returns.slice(-Math.min(30, returns.length))) || Math.abs(change24h) || 2

  const ohlc = hasOhlc(candles)
  const atr = ohlc ? wilderAtr(candles, 14) : null
  const atrPct = atr !== null && last > 0 ? (atr / last) * 100 : closeRangeProxy(closes, 14)
  const atrMethod = atr !== null ? 'ohlc' : 'close-proxy'
  const bandPct = clamp(atrPct, 1.5, 14.5)

  const window = closes.slice(-look)
  const hi = Math.max(...window)
  const lo = Math.min(...window)
  const range = ((hi - lo) / last) * 100
  const drawdown = (last / hi - 1) * 100
  const distSupport = (last / lo - 1) * 100
  const distResistance = (hi / last - 1) * 100

  const volume = volumeView(candles.map(candle => candle.v))
  const emaSpread = (emaFast / emaSlow - 1) * 100
  const crossBull = emaFast > emaSlow
  const aboveLong = last > baseline * 1.002
  const belowLong = last < baseline * 0.998

  const reasons: Reason[] = []
  add(
    reasons,
    clamp(emaSpread * 6, -24, 24),
    crossBull ? 'Fast average is above the slow average' : 'Fast average is below the slow average',
    `The ${fastPeriod}-bar average is ${emaSpread.toFixed(2)}% ${crossBull ? 'above' : 'below'} the ${slowPeriod}-bar average.`
  )
  add(
    reasons,
    clamp(trendSlope * 1.15, -15, 15),
    trendSlope >= 0 ? 'Slow average is rising' : 'Slow average is falling',
    `Slope over the trend window is ${trendSlope >= 0 ? '+' : ''}${trendSlope.toFixed(2)}%.`
  )
  if (aboveLong) add(reasons, 10, 'Price is above the long average', `Long average is ${baseline.toFixed(4)}.`)
  else if (belowLong) add(reasons, -10, 'Price is below the long average', `Long average is ${baseline.toFixed(4)}.`)
  else add(reasons, 0, 'Price is on the long average', `Last price and the long average are within 0.2%.`, 'warn')

  add(
    reasons,
    clamp(momentum * 1.15, -19, 19),
    momentum >= 0 ? 'Lookback momentum is up' : 'Lookback momentum is down',
    `${look}-bar move is ${momentum >= 0 ? '+' : ''}${momentum.toFixed(2)}%.`
  )

  if (rsiNow < 30) add(reasons, 16, 'RSI is in the oversold zone', `14-bar RSI is ${rsiNow.toFixed(1)}.`)
  else if (rsiNow > 74) add(reasons, -16, 'RSI is overheated', `14-bar RSI is ${rsiNow.toFixed(1)}.`)
  else if (rsiNow >= 42 && rsiNow <= 62) add(reasons, 7, 'RSI is in the middle of its range', `14-bar RSI is ${rsiNow.toFixed(1)}.`)
  else add(reasons, 0, 'RSI is off the middle, not at an extreme', `14-bar RSI is ${rsiNow.toFixed(1)}.`, 'warn')

  add(
    reasons,
    clamp(macdPct * 52, -14, 14),
    macdHist >= 0 ? 'MACD histogram is positive' : 'MACD histogram is negative',
    `Histogram is ${macdPct.toFixed(3)}% of the price. Line minus its 9-bar average.`
  )
  add(reasons, change24h >= 0 ? 5 : -5, change24h >= 0 ? 'Last day is up' : 'Last day is down', `24h move is ${change24h >= 0 ? '+' : ''}${change24h.toFixed(2)}%.`)
  add(reasons, change7d >= 0 ? 7 : -7, change7d >= 0 ? 'Last week is up' : 'Last week is down', `7-day move is ${change7d >= 0 ? '+' : ''}${change7d.toFixed(2)}%.`)

  if (drawdown < -22) add(reasons, 9, 'Price is deep below the window high', `Drawdown from the window high is ${drawdown.toFixed(2)}%.`)
  else if (drawdown > -3) add(reasons, -5, 'Price is pressing the window high', `Drawdown from the window high is ${drawdown.toFixed(2)}%.`)
  else add(reasons, 3, 'Price is mid-window', `Drawdown from the window high is ${drawdown.toFixed(2)}%.`)

  if (distSupport < 3) add(reasons, 5, 'Price is near the window low', `Support ${lo.toFixed(4)}, resistance ${hi.toFixed(4)}.`)
  else if (distResistance < 3) add(reasons, -5, 'Price is near the window high', `Support ${lo.toFixed(4)}, resistance ${hi.toFixed(4)}.`)
  else add(reasons, 1, 'Price is away from the window extremes', `Support ${lo.toFixed(4)}, resistance ${hi.toFixed(4)}.`)

  if (volume.rank === null) {
    add(reasons, 0, 'Volume did not add a point', 'The feed had no varying volume, so volume is left out of the score.', 'warn')
  } else if (volume.rank > 62) {
    add(reasons, 4, 'Recent volume is in the upper part of its range', `Volume percentile ${volume.rank.toFixed(0)}.`)
  } else if (volume.rank < 22) {
    add(reasons, -3, 'Recent volume is thin versus its own history', `Volume percentile ${volume.rank.toFixed(0)}.`)
  } else {
    add(reasons, 0, 'Volume is ordinary', `Volume percentile ${volume.rank.toFixed(0)}.`, 'warn')
  }

  if (vol > risk.maxVol) add(reasons, -9, 'Volatility is above this risk setting', `30-bar sigma is ${vol.toFixed(2)}%. The ${risk.label.toLowerCase()} ceiling is ${risk.maxVol}%.`)
  else if (vol < 3) add(reasons, 3, 'Volatility is quiet', `30-bar sigma is ${vol.toFixed(2)}%.`)
  else add(reasons, 0, 'Volatility is inside this risk setting', `30-bar sigma is ${vol.toFixed(2)}%.`, 'warn')

  if (volume.thin) add(reasons, -6, 'Recent volume is weak versus its baseline', 'The last few bars are under 55% of the trailing average volume.', 'warn')

  let score = scoreOf(reasons)
  const chop = Math.abs(score) < 12 || (range < 5 && Math.abs(momentum) < 3)
  let signal: SignalSide = 'HOLD'
  if (score >= risk.buy && !chop) signal = 'BUY'
  if (score <= risk.sell && !chop) signal = 'SELL'
  if (chop && (score >= risk.buy || score <= risk.sell)) {
    add(
      reasons,
      0,
      'Chop filter keeps the call at hold',
      'The score has crossed a line, but the window is too tight or the score is still near zero. The call stays hold.',
      'warn'
    )
  }
  if (signal === 'BUY' && vol > risk.maxVol * 1.35) {
    add(
      reasons,
      -6,
      'Volatility lock keeps a buy at hold',
      `Sigma is above ${ (risk.maxVol * 1.35).toFixed(1) }%, so a fresh buy call is held back.`,
      'warn'
    )
    score = scoreOf(reasons)
    signal = 'HOLD'
  }

  const entryBias = signal === 'BUY' ? 0.18 : 0.08
  const down = signal === 'SELL'
  const step = (mult: number, sellDown: boolean) => last * (1 + ((sellDown ? -1 : 1) * bandPct * mult) / 100)
  const levels = {
    entry1: last * (1 - (bandPct * entryBias) / 100),
    entry2: last * (1 - (bandPct * 0.55) / 100),
    entry3: last * (1 - (bandPct * 1.05) / 100),
    stop: down ? step(risk.stop, false) : last * (1 - (bandPct * risk.stop) / 100),
    tp1: down ? step(risk.tp1, true) : step(risk.tp1, false),
    tp2: down ? step(risk.tp2, true) : step(risk.tp2, false),
    tp3: down ? step(risk.tp3, true) : step(risk.tp3, false),
    support: lo,
    resistance: hi,
    noChase: last * (1 + (bandPct * 0.35) / 100)
  }

  const regime =
    crossBull && momentum > 0 && aboveLong
      ? 'Bull trend'
      : !crossBull && momentum < 0 && belowLong
        ? 'Bear trend'
        : range > 18
          ? 'Volatile range'
          : 'Chop / range'

  const historyNote =
    candles.length < tf.emaSlow
      ? `This timeframe wants ${tf.emaSlow} bars and the loaded history has ${candles.length}. Slow averages are shorter than their full setting.`
      : null

  const confidenceParts = confidenceFor({
    reasons,
    score,
    candles: candles.length,
    stale: input.stale === true,
    vol,
    chop,
    thin: volume.thin
  })
  const confidence = clamp(
    confidenceParts.reduce((sum, part) => sum + part.points, 0),
    8,
    90
  )

  return {
    price: last,
    score,
    signal,
    confidence,
    confidenceParts,
    regime,
    reasons,
    vol,
    range,
    drawdown,
    atrPct,
    atrMethod,
    bandPct,
    levels,
    rsi: rsiNow,
    emaFast,
    emaSlow,
    baseline,
    momentum,
    change24h,
    change7d,
    trendSlope,
    volumeRank: volume.rank,
    historyNote,
    chop
  }
}

function confidenceFor(input: {
  reasons: Reason[]
  score: number
  candles: number
  stale: boolean
  vol: number
  chop: boolean
  thin: boolean
}): ConfidencePart[] {
  const directed = input.reasons.filter(reason => reason.points !== 0)
  const weight = directed.reduce((sum, reason) => sum + Math.abs(reason.points), 0)
  let share = 0
  if (weight > 0 && input.score !== 0) {
    const sign = Math.sign(input.score)
    const aligned = directed.filter(reason => Math.sign(reason.points) === sign).reduce((sum, reason) => sum + Math.abs(reason.points), 0)
    share = aligned / weight
  }
  const parts: ConfidencePart[] = [
    {
      label: 'Agreement',
      points: Math.round(share * 46),
      detail: `${Math.round(share * 100)}% of the scored points lean the same way as the total.`
    },
    {
      label: 'Score strength',
      points: Math.min(22, Math.round(Math.abs(input.score) * 0.22)),
      detail: 'How far the score sits from zero. A small score stays a weak call.'
    },
    {
      label: 'History',
      points: input.candles >= 200 ? 12 : input.candles >= 80 ? 8 : 4,
      detail: `${input.candles} bars in the series used for this reading.`
    },
    {
      label: 'Freshness',
      points: input.stale ? 0 : 8,
      detail: input.stale ? 'The market reading is marked stale, so freshness adds nothing.' : 'The market reading is inside the fresh window.'
    }
  ]
  const volPenalty = Math.round(Math.max(0, input.vol - 6) * 1.6)
  if (volPenalty) parts.push({ label: 'Volatility drag', points: -volPenalty, detail: `Sigma is ${input.vol.toFixed(2)}%, above 6%.` })
  if (input.chop) parts.push({ label: 'Chop', points: -10, detail: 'The window is choppy, so the call is easier to knock back to hold.' })
  if (input.thin) parts.push({ label: 'Thin volume', points: -6, detail: 'Recent volume is weak versus its own baseline.' })
  return parts
}

export function readingReasonsSum(reading: SignalReading): number {
  return clamp(
    reading.reasons.reduce((sum, reason) => sum + reason.points, 0),
    -100,
    100
  )
}
