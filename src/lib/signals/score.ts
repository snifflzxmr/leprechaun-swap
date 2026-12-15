import type { SignalAssetId } from '@/lib/signals/asset'
import { CALIBRATION_WINDOW, calibrationFor, calibrationPair, lookupHit } from '@/lib/signals/calibration'
import { applyConfirmation } from '@/lib/signals/confirm'
import {
  adx,
  atrSeries,
  clamp,
  closeRangeProxy,
  ema,
  macd,
  percentChange,
  percentileRank,
  rsi,
  sma,
  standardDeviation,
  type MacdPoint
} from '@/lib/signals/indicators'
import { ACTIVE_POLICY, policyUsesTrend, type SignalPolicy } from '@/lib/signals/policy'
import { RISK, TIMEFRAME, type RiskId, type TimeframeId } from '@/lib/signals/profiles'
import type { Candle, ConfidencePart, Reason, SignalLevels, SignalReading, SignalSide } from '@/lib/signals/types'

const MIN_BARS = 35

export type SignalInput = {
  candles: Candle[]
  risk: RiskId
  timeframe: TimeframeId
  change24h?: number | null
  change7d?: number | null
  stale?: boolean
  /** Hours each candle represents. Defaults to the timeframe. A scalp fallback on daily bars passes 24. */
  barHours?: number
  /** Defaults to the tuned policy. Pass LEGACY_POLICY to score the previous call rules. */
  policy?: SignalPolicy
  /**
   * When false, confidence stays the agreement gauge. The page uses the counted
   * hit-rate bands. The backtest passes false to reprint the old gauge.
   */
  calibrate?: boolean
  /** Which asset's hit-rate table to read. Defaults to Monero so existing callers stay put. */
  asset?: SignalAssetId
}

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

function averageOf(values: number[]): number {
  let sum = 0
  for (const value of values) sum += value
  return sum / values.length
}

function valueAt(full: Array<number | null>, running: number, period: number, index: number): number | null {
  const length = index + 1
  if (length < period) return running / length
  const value = full[index]
  return value === null ? null : value
}

function histogramAt(series: MacdPoint[], index: number): number {
  for (let i = index; i >= 0; i--) {
    const value = series[i]?.histogram
    if (value !== null && value !== undefined) return value
  }
  return 0
}

/** Matches slopePercent on the defined slow-average values of this prefix. */
function slowSlope(slow: Array<number | null>, index: number, trendWindow: number, slowPeriod: number): number {
  const first = slowPeriod - 1
  if (index < first) return 0
  const count = index - first + 1
  if (count < 2) return 0
  const span = Math.min(trendWindow, count - 1)
  const start = slow[first + (count - span)]
  const end = slow[index]
  if (start === null || end === null || !start) return 0
  return (end / start - 1) * 100
}

function volumeView(series: number[]): { rank: number | null; thin: boolean } {
  if (series.length < 5) return { rank: null, thin: false }
  const window = series.slice(-90)
  const span = Math.max(...window) - Math.min(...window)
  if (!(span > 0)) return { rank: null, thin: false }
  const recent = window.slice(-3)
  const recentAvg = averageOf(recent)
  const base = averageOf(series.slice(-30))
  return { rank: percentileRank(recentAvg, window), thin: recentAvg < base * 0.55 }
}

function barHasRange(candle: Candle): boolean {
  return candle.h > candle.l && candle.h >= candle.c && candle.l <= candle.c && candle.h - candle.l > candle.c * 1e-8
}

function moveOver(closes: number[], index: number, bars: number): number {
  if (index < bars) return 0
  return percentChange(closes[index], closes[index - bars]) ?? 0
}

function impulsePoints(change: number, cap: number, gain: number, mode: SignalPolicy['impulse']): number {
  if (mode === 'binary') return change >= 0 ? cap : -cap
  if (Math.abs(change) < 0.4) return 0
  return clamp(change * gain, -cap, cap)
}

function levelsFor(last: number, bandPct: number, risk: (typeof RISK)[RiskId], signal: SignalSide, lo: number, hi: number): SignalLevels {
  const entryBias = signal === 'BUY' ? 0.18 : 0.08
  const down = signal === 'SELL'
  const step = (mult: number, sellDown: boolean) => last * (1 + ((sellDown ? -1 : 1) * bandPct * mult) / 100)
  return {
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
}

function confidenceFor(input: {
  reasons: Reason[]
  score: number
  candles: number
  stale: boolean
  vol: number
  chop: boolean
  thin: boolean
  trending: boolean
  trendFilter: boolean
  risk: RiskId
  timeframe: TimeframeId
  calibrate: boolean
  asset: SignalAssetId
}): ConfidencePart[] {
  const band = input.calibrate ? lookupHit(calibrationFor(input.asset)[input.timeframe]?.[input.risk], Math.abs(input.score), input.trending) : null
  if (band) {
    const horizon = TIMEFRAME[input.timeframe].horizonLabel
    const pct = Math.round(band.hit * 100)
    const where = !input.trendFilter ? '' : input.trending ? 'trend ' : 'range '
    const parts: ConfidencePart[] = [
      {
        label: 'Past hit rate',
        points: pct,
        detail: `Of ${band.calls} ${where}calls with a score this far from zero, ${pct}% were followed by a matching move over the next ${horizon}. Counted once per ${horizon} on ${calibrationPair(input.asset)}, ${CALIBRATION_WINDOW}, and shrunk toward 50% so a thin bin cannot print a certainty. Not a forecast.`
      }
    ]
    if (input.stale) {
      parts.push({
        label: 'Stale feed',
        points: -8,
        detail: 'The market reading is marked stale, so this is less sure than the counted rate.'
      })
    }
    return parts
  }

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
      detail: 'How far the score sits from zero. This gauge is not a counted hit rate.'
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

type Draft = {
  index: number
  raw: SignalSide
  score: number
  reasons: Reason[]
  chop: boolean
  price: number
  regime: string
  vol: number
  range: number
  drawdown: number
  atrPct: number
  atrMethod: 'ohlc' | 'close-proxy'
  bandPct: number
  lo: number
  hi: number
  rsi: number
  emaFast: number
  emaSlow: number
  baseline: number
  momentum: number
  change24h: number
  change7d: number
  trendSlope: number
  volumeRank: number | null
  thin: boolean
  historyNote: string | null
  adx: number | null
  trending: boolean
  trendFilter: boolean
  stale: boolean
}

function toReading(
  draft: Draft,
  signal: SignalSide,
  risk: (typeof RISK)[RiskId],
  timeframe: TimeframeId,
  confirmBars: number,
  calibrate: boolean,
  asset: SignalAssetId
): SignalReading {
  const reasons = draft.reasons
  if (confirmBars > 1 && signal !== draft.raw) {
    add(
      reasons,
      0,
      'Confirmation is still waiting',
      `The raw call is ${draft.raw}. The published call stays ${signal} until ${confirmBars} closes agree.`,
      'warn'
    )
  }
  const confidenceParts = confidenceFor({
    reasons,
    score: draft.score,
    candles: draft.index + 1,
    stale: draft.stale,
    vol: draft.vol,
    chop: draft.chop,
    thin: draft.thin,
    trending: draft.trending,
    trendFilter: draft.trendFilter,
    risk: risk.id,
    timeframe,
    calibrate,
    asset
  })
  const confidence = clamp(
    confidenceParts.reduce((sum, part) => sum + part.points, 0),
    8,
    90
  )
  return {
    price: draft.price,
    score: draft.score,
    signal,
    confidence,
    confidenceParts,
    regime: draft.regime,
    reasons,
    vol: draft.vol,
    range: draft.range,
    drawdown: draft.drawdown,
    atrPct: draft.atrPct,
    atrMethod: draft.atrMethod,
    bandPct: draft.bandPct,
    levels: levelsFor(draft.price, draft.bandPct, risk, signal, draft.lo, draft.hi),
    rsi: draft.rsi,
    emaFast: draft.emaFast,
    emaSlow: draft.emaSlow,
    baseline: draft.baseline,
    momentum: draft.momentum,
    change24h: draft.change24h,
    change7d: draft.change7d,
    trendSlope: draft.trendSlope,
    volumeRank: draft.volumeRank,
    historyNote: draft.historyNote,
    chop: draft.chop,
    adx: draft.adx,
    rawSignal: draft.raw,
    trending: draft.trending,
    trendFilter: draft.trendFilter
  }
}

/**
 * One pass over the candles. Bar i uses only candles 0..i. The published call
 * can wait for confirmation, which is path-dependent and still causal.
 */
export function signalSeries(input: SignalInput): Array<SignalReading | null> {
  const candles = input.candles.filter(candle => Number.isFinite(candle.c) && candle.c > 0 && Number.isFinite(candle.t))
  const out: Array<SignalReading | null> = Array(candles.length).fill(null)
  if (candles.length < MIN_BARS) return out

  const risk = RISK[input.risk]
  const tf = TIMEFRAME[input.timeframe]
  const policy = input.policy ?? ACTIVE_POLICY
  const barHours = input.barHours ?? tf.barHours
  const closes = candles.map(candle => candle.c)
  const fastEma = ema(closes, tf.emaFast)
  const slowEma = ema(closes, tf.emaSlow)
  const sma200 = closes.length >= 200 ? sma(closes, 200) : null
  const rsiSeries = rsi(closes, 14)
  const macdSeries = macd(closes)
  const atr = atrSeries(candles, 14)
  const adxSeries = adx(candles, 14)
  const returns: number[] = [0]
  for (let i = 1; i < closes.length; i++) {
    const prev = closes[i - 1]
    returns.push(prev && prev > 0 ? (closes[i] / prev - 1) * 100 : 0)
  }
  const bars24 = Math.max(1, Math.round(24 / barHours))
  const bars7 = Math.max(1, Math.round((24 * 7) / barHours))
  const trendOn = policyUsesTrend(policy)
  const positive: number[] = []
  let running = 0
  let ohlc = false
  const drafts: Draft[] = []

  for (let i = 0; i < candles.length; i++) {
    const candle = candles[i]
    if (!candle) continue
    running += candle.c
    if (barHasRange(candle)) ohlc = true
    if (candle.v !== null && candle.v > 0) positive.push(candle.v)
    if (i < MIN_BARS - 1) continue

    const length = i + 1
    const last = candle.c
    const fastPeriod = Math.min(tf.emaFast, length)
    const slowPeriod = Math.min(tf.emaSlow, length)
    const emaFast = valueAt(fastEma, running, tf.emaFast, i)
    const emaSlow = valueAt(slowEma, running, tf.emaSlow, i)
    const baseline = length >= 200 && sma200 ? sma200[i] : running / length
    if (emaFast === null || emaSlow === null || !(emaSlow > 0) || baseline === null || !(baseline > 0)) continue

    const trendSlope = slowSlope(slowEma, i, tf.trendWindow, tf.emaSlow)
    const rsiNow = rsiSeries[i] ?? 50
    const macdHist = histogramAt(macdSeries, i)
    const macdPct = (macdHist / last) * 100
    const look = Math.min(tf.lookback, length - 1)
    const momentum = percentChange(last, closes[i - look] ?? last) ?? 0
    const isLast = i === candles.length - 1
    const change24h = isLast && input.change24h != null ? input.change24h : moveOver(closes, i, bars24)
    const change7d = isLast && input.change7d != null ? input.change7d : moveOver(closes, i, bars7)
    const volWindow = returns.slice(Math.max(1, i - 29), i + 1)
    const vol = standardDeviation(volWindow) || Math.abs(change24h) || 2
    const atrValue = ohlc ? atr[i] : null
    const atrPct = atrValue !== null && last > 0 ? (atrValue / last) * 100 : closeRangeProxy(closes.slice(0, i + 1), 14)
    const atrMethod = atrValue !== null ? 'ohlc' : 'close-proxy'
    const bandPct = clamp(atrPct, 1.5, 14.5)
    let hi = closes[i - look + 1] ?? last
    let lo = hi
    for (let k = i - look + 1; k <= i; k++) {
      const price = closes[k] ?? last
      if (price > hi) hi = price
      if (price < lo) lo = price
    }
    const range = ((hi - lo) / last) * 100
    const drawdown = (last / hi - 1) * 100
    const distSupport = (last / lo - 1) * 100
    const distResistance = (hi / last - 1) * 100
    const volume = volumeView(positive)
    const emaSpread = (emaFast / emaSlow - 1) * 100
    const crossBull = emaFast > emaSlow
    const aboveLong = last > baseline * 1.002
    const belowLong = last < baseline * 0.998
    const adxPoint = adxSeries[i]
    const adxValue = adxPoint?.adx ?? null
    const trending = trendOn && adxValue !== null && adxValue >= policy.trendAdx
    const uptrend = trending && (adxPoint?.plusDI ?? 0) > (adxPoint?.minusDI ?? 0)
    const downtrend = trending && (adxPoint?.minusDI ?? 0) > (adxPoint?.plusDI ?? 0)
    const inRange = trendOn && adxValue !== null && adxValue < policy.rangeAdx
    const reasons: Reason[] = []

    let emaPoints = clamp(emaSpread * 6, -24, 24)
    let emaDetail = `The ${fastPeriod}-bar average is ${emaSpread.toFixed(2)}% ${crossBull ? 'above' : 'below'} the ${slowPeriod}-bar average.`
    if (inRange && policy.fadeEmaInRange) {
      emaPoints *= 0.5
      emaDetail += ' A range halves this weight.'
    }
    add(reasons, emaPoints, crossBull ? 'Fast average is above the slow average' : 'Fast average is below the slow average', emaDetail)
    add(
      reasons,
      clamp(trendSlope * 1.15, -15, 15),
      trendSlope >= 0 ? 'Slow average is rising' : 'Slow average is falling',
      `Slope over the trend window is ${trendSlope >= 0 ? '+' : ''}${trendSlope.toFixed(2)}%.`
    )
    if (aboveLong) add(reasons, 10, 'Price is above the long average', `Long average is ${baseline.toFixed(4)}.`)
    else if (belowLong) add(reasons, -10, 'Price is below the long average', `Long average is ${baseline.toFixed(4)}.`)
    else add(reasons, 0, 'Price is on the long average', 'Last price and the long average are within 0.2%.', 'warn')

    add(
      reasons,
      clamp(momentum * 1.15, -19, 19),
      momentum >= 0 ? 'Lookback momentum is up' : 'Lookback momentum is down',
      `${look}-bar move is ${momentum >= 0 ? '+' : ''}${momentum.toFixed(2)}%.`
    )

    if (policy.rsiFollowsTrend && uptrend && rsiNow > 74) {
      add(
        reasons,
        0,
        'RSI is stretched in an uptrend',
        `14-bar RSI is ${rsiNow.toFixed(1)}. ADX says the trend is up, so a stretched reading does not add sell points.`,
        'warn'
      )
    } else if (policy.rsiFollowsTrend && downtrend && rsiNow < 30) {
      add(
        reasons,
        0,
        'RSI is stretched in a downtrend',
        `14-bar RSI is ${rsiNow.toFixed(1)}. ADX says the trend is down, so a stretched reading does not add buy points.`,
        'warn'
      )
    } else if (rsiNow < 30) add(reasons, 16, 'RSI is in the oversold zone', `14-bar RSI is ${rsiNow.toFixed(1)}.`)
    else if (rsiNow > 74) add(reasons, -16, 'RSI is overheated', `14-bar RSI is ${rsiNow.toFixed(1)}.`)
    else if (rsiNow >= 42 && rsiNow <= 62) add(reasons, 7, 'RSI is in the middle of its range', `14-bar RSI is ${rsiNow.toFixed(1)}.`)
    else add(reasons, 0, 'RSI is off the middle, not at an extreme', `14-bar RSI is ${rsiNow.toFixed(1)}.`, 'warn')

    add(
      reasons,
      clamp(macdPct * 52, -14, 14),
      macdHist >= 0 ? 'MACD histogram is positive' : 'MACD histogram is negative',
      `Histogram is ${macdPct.toFixed(3)}% of the price. Line minus its 9-bar average.`
    )
    const dayPoints = impulsePoints(change24h, 5, 0.9, policy.impulse)
    const weekPoints = impulsePoints(change7d, 7, 0.35, policy.impulse)
    add(
      reasons,
      dayPoints,
      dayPoints > 0 ? 'Last day is up' : dayPoints < 0 ? 'Last day is down' : 'Last day is quiet',
      `24h move is ${change24h >= 0 ? '+' : ''}${change24h.toFixed(2)}%.`
    )
    add(
      reasons,
      weekPoints,
      weekPoints > 0 ? 'Last week is up' : weekPoints < 0 ? 'Last week is down' : 'Last week is quiet',
      `7-day move is ${change7d >= 0 ? '+' : ''}${change7d.toFixed(2)}%.`
    )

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

    if (trendOn && adxPoint) {
      const tone = trending ? 'good' : inRange ? 'warn' : 'warn'
      const label = trending ? 'ADX reads a trend' : inRange ? 'ADX reads a range' : 'ADX is between range and trend'
      add(reasons, 0, label, `14-bar ADX is ${adxPoint.adx.toFixed(1)}. +DI ${adxPoint.plusDI.toFixed(1)}, -DI ${adxPoint.minusDI.toFixed(1)}. A trend starts at ${policy.trendAdx}. A range is below ${policy.rangeAdx}.`, tone)
    }

    let score = scoreOf(reasons)
    const chop = Math.abs(score) < 12 || (range < 5 && Math.abs(momentum) < 3)
    const buyAt = risk.buy + policy.thresholdPad + (inRange ? policy.rangePad : 0)
    const sellAt = risk.sell - policy.thresholdPad - (inRange ? policy.rangePad : 0)
    let raw: SignalSide = 'HOLD'
    if (score >= buyAt && !chop) raw = 'BUY'
    if (score <= sellAt && !chop) raw = 'SELL'
    if (chop && (score >= buyAt || score <= sellAt)) {
      add(
        reasons,
        0,
        'Chop filter keeps the call at hold',
        'The score has crossed a line, but the window is too tight or the score is still near zero. The call stays hold.',
        'warn'
      )
    } else if (inRange && policy.rangePad > 0 && ((score >= risk.buy + policy.thresholdPad && score < buyAt) || (score <= risk.sell - policy.thresholdPad && score > sellAt))) {
      add(
        reasons,
        0,
        'Range regime keeps the call at hold',
        `ADX is under ${policy.rangeAdx}, so the score has to clear an extra ${policy.rangePad} points to leave hold.`,
        'warn'
      )
    }
    if (raw === 'BUY' && vol > risk.maxVol * 1.35) {
      add(
        reasons,
        -6,
        'Volatility lock keeps a buy at hold',
        `Sigma is above ${(risk.maxVol * 1.35).toFixed(1)}%, so a fresh buy call is held back.`,
        'warn'
      )
      score = scoreOf(reasons)
      raw = 'HOLD'
    }

    const regime =
      trending && adxPoint
        ? adxPoint.plusDI >= adxPoint.minusDI
          ? 'Bull trend'
          : 'Bear trend'
        : inRange
          ? range > 18
            ? 'Volatile range'
            : 'Chop / range'
          : crossBull && momentum > 0 && aboveLong
            ? 'Bull trend'
            : !crossBull && momentum < 0 && belowLong
              ? 'Bear trend'
              : range > 18
                ? 'Volatile range'
                : 'Chop / range'

    drafts.push({
      index: i,
      raw,
      score,
      reasons,
      chop,
      price: last,
      regime,
      vol,
      range,
      drawdown,
      atrPct,
      atrMethod,
      bandPct,
      lo,
      hi,
      rsi: rsiNow,
      emaFast,
      emaSlow,
      baseline,
      momentum,
      change24h,
      change7d,
      trendSlope,
      volumeRank: volume.rank,
      thin: volume.thin,
      historyNote:
        length < tf.emaSlow
          ? `This timeframe wants ${tf.emaSlow} bars and the loaded history has ${length}. Slow averages are shorter than their full setting.`
          : null,
      adx: adxValue,
      trending,
      trendFilter: trendOn,
      stale: isLast && input.stale === true
    })
  }

  const published = applyConfirmation(
    drafts.map(draft => draft.raw),
    policy.confirmBars
  )
  drafts.forEach((draft, index) => {
    const signal = published[index] ?? draft.raw
    out[draft.index] = toReading(draft, signal, risk, input.timeframe, policy.confirmBars, input.calibrate !== false, input.asset ?? 'xmr')
  })
  return out
}

export function computeSignal(input: SignalInput): SignalReading | null {
  const series = signalSeries(input)
  for (let i = series.length - 1; i >= 0; i--) {
    const reading = series[i]
    if (reading) return reading
  }
  return null
}

export function readingReasonsSum(reading: SignalReading): number {
  return clamp(
    reading.reasons.reduce((sum, reason) => sum + reason.points, 0),
    -100,
    100
  )
}
