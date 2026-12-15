import assert from 'node:assert/strict'
import test from 'node:test'
import { fitHitBands, lookupHit, shrinkHit } from '../src/lib/signals/calibration.ts'
import { applyConfirmation } from '../src/lib/signals/confirm.ts'
import { evaluateWindow } from '../src/lib/signals/evaluate.ts'
import { adx, atrSeries, wilderAtr } from '../src/lib/signals/indicators.ts'
import { LEGACY_POLICY } from '../src/lib/signals/policy.ts'
import { computeSignal, signalSeries } from '../src/lib/signals/score.ts'
import type { Candle } from '../src/lib/signals/types.ts'

function near(actual: number | null, expected: number, places = 6) {
  assert.ok(actual !== null)
  assert.ok(Math.abs(actual - expected) < 10 ** -places, `${actual} !~ ${expected}`)
}

function candles(closes: number[]): Candle[] {
  const day = 86_400_000
  return closes.map((close, index) => ({
    t: Date.UTC(2024, 0, 1) + index * day,
    o: close,
    h: close * 1.01,
    l: close * 0.99,
    c: close,
    v: 100 + index
  }))
}

test('Wilder ATR series ends on the same value as wilderAtr', () => {
  const bars = [
    { h: 10, l: 10, c: 10 },
    { h: 12, l: 9, c: 11 },
    { h: 11, l: 8, c: 9 },
    { h: 14, l: 9, c: 13 },
    { h: 15, l: 12, c: 14 }
  ]
  const series = atrSeries(bars, 3)
  near(series[3], 3.6666666667, 6)
  near(series[4], wilderAtr(bars, 3), 8)
  near(wilderAtr(bars, 3), 3.4444444444, 6)
})

test('ADX matches a hand-smoothed period of 3', () => {
  const bars = [
    { h: 10, l: 10, c: 10 },
    { h: 12, l: 9, c: 11 },
    { h: 11, l: 8, c: 9 },
    { h: 14, l: 9, c: 13 },
    { h: 15, l: 12, c: 14 },
    { h: 13, l: 11, c: 12 }
  ]
  const series = adx(bars, 3)
  assert.equal(series[4], null)
  const point = series[5]
  assert.ok(point)
  near(point.plusDI, 29.213483, 4)
  near(point.minusDI, 14.606742, 4)
  near(point.adx, 57.777778, 4)
})

test('confirmation waits for consecutive closes and one bar does not', () => {
  assert.deepEqual(applyConfirmation(['BUY', 'SELL', 'SELL', 'HOLD', 'HOLD'], 1), ['BUY', 'SELL', 'SELL', 'HOLD', 'HOLD'])
  assert.deepEqual(applyConfirmation(['BUY', 'SELL', 'SELL', 'HOLD', 'HOLD'], 2), ['HOLD', 'HOLD', 'SELL', 'SELL', 'HOLD'])
  assert.deepEqual(applyConfirmation(['BUY', 'BUY', 'HOLD', 'BUY'], 2), ['HOLD', 'BUY', 'BUY', 'BUY'])
})

test('the legacy policy still scores a steady climb and a steady drop', () => {
  const up = computeSignal({
    candles: candles(Array.from({ length: 220 }, (_, index) => 100 + index * 0.8)),
    risk: 'normal',
    timeframe: 'swing',
    policy: LEGACY_POLICY
  })
  const down = computeSignal({
    candles: candles(Array.from({ length: 220 }, (_, index) => 300 - index * 0.8)),
    risk: 'normal',
    timeframe: 'swing',
    policy: LEGACY_POLICY
  })
  assert.ok(up)
  assert.ok(down)
  assert.equal(up.signal, 'BUY')
  assert.equal(down.signal, 'SELL')
  near(up.score, 52.1898734177, 6)
  near(down.score, -47.5, 6)
  assert.equal(up.rawSignal, up.signal)
  assert.equal(up.trendFilter, false)
  assert.equal(up.confidenceParts[0]?.label, 'Past hit rate')
  assert.equal(up.confidence, 49)
  assert.match(up.confidenceParts[0]?.detail ?? '', /2019-01-01 through 2024-12-31/)
  assert.match(up.confidenceParts[0]?.detail ?? '', /XMR-USD/)
  assert.match(up.confidenceParts[0]?.detail ?? '', /Not a forecast/)
  assert.equal(/range calls/.test(up.confidenceParts[0]?.detail ?? ''), false)
})

test('bitcoin confidence reads the BTC hit-rate table, not the Monero one', () => {
  const reading = computeSignal({
    candles: candles(Array.from({ length: 220 }, (_, index) => 100 + index * 0.8)),
    risk: 'normal',
    timeframe: 'swing',
    policy: LEGACY_POLICY,
    asset: 'btc'
  })
  assert.ok(reading)
  assert.equal(reading.signal, 'BUY')
  assert.equal(reading.confidenceParts[0]?.label, 'Past hit rate')
  assert.match(reading.confidenceParts[0]?.detail ?? '', /BTC-USD/)
  assert.equal(/XMR-USD/.test(reading.confidenceParts[0]?.detail ?? ''), false)
  assert.equal(reading.confidence, 58)
  const band = lookupHit(
    [
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5833333333333334, calls: 148 }
    ],
    Math.abs(reading.score),
    false
  )
  assert.equal(band?.calls, 148)
})

test('a steady climb stays a buy when the trend filter ignores a stretched RSI', () => {
  const reading = computeSignal({
    candles: candles(Array.from({ length: 220 }, (_, index) => 100 + index * 0.8)),
    risk: 'normal',
    timeframe: 'swing',
    policy: { ...LEGACY_POLICY, trendAdx: 20, rangeAdx: 18, rsiFollowsTrend: true, confirmBars: 2 }
  })
  assert.ok(reading)
  assert.equal(reading.signal, 'BUY')
  assert.equal(reading.trending, true)
  const rsi = reading.reasons.find(reason => reason.label.startsWith('RSI'))
  assert.ok(rsi)
  assert.equal(rsi.points, 0)
  assert.match(rsi.label, /uptrend/)
  const series = signalSeries({
    candles: candles(Array.from({ length: 220 }, (_, index) => 100 + index * 0.8)),
    risk: 'normal',
    timeframe: 'swing',
    policy: { ...LEGACY_POLICY, confirmBars: 2 }
  })
  const firstBuy = series.findIndex(row => row?.rawSignal === 'BUY')
  assert.ok(firstBuy > 0)
  assert.equal(series[firstBuy]?.signal, 'HOLD')
  assert.equal(series[firstBuy + 1]?.signal, 'BUY')
})

test('the long-or-flat window matches a hand ledger', () => {
  const day = 86_400_000
  const points = [
    { t: 0, close: 100, signal: 'HOLD' as const, score: 0, confidence: 50, trend: false },
    { t: day, close: 100, signal: 'BUY' as const, score: 30, confidence: 80, trend: true },
    { t: 2 * day, close: 110, signal: 'HOLD' as const, score: 10, confidence: 40, trend: false },
    { t: 3 * day, close: 110, signal: 'SELL' as const, score: -30, confidence: 70, trend: true },
    { t: 4 * day, close: 99, signal: 'HOLD' as const, score: 0, confidence: 40, trend: false }
  ]
  const report = evaluateWindow(points, { from: 0, to: 5 * day, horizon: 2 })
  near(report.strategyReturn, 10, 6)
  near(report.buyHoldReturn, -1, 6)
  near(report.excessReturn, 11, 6)
  near(report.maxDrawdown, 0, 6)
  assert.equal(report.buys, 1)
  assert.equal(report.sells, 0)
  assert.equal(report.hits, 1)
  assert.equal(report.flips, 4)
  assert.equal(report.positionFlips, 2)
  assert.equal(report.sparseCalls, 1)
})

test('hit-rate bands shrink a small sample toward one half', () => {
  near(shrinkHit(8, 8), 0.75, 8)
  const calls = Array.from({ length: 12 }, () => ({ score: 30, trend: false, hit: true, signal: 'BUY' as const }))
  const bands = fitHitBands(calls)
  const specific = lookupHit(bands, 30, false)
  assert.ok(specific)
  assert.equal(specific.calls, 12)
  near(specific.hit, 0.8, 8)
  assert.ok((specific.maxAbs - specific.minAbs) < 100)
})
