/**
 * Offline evaluation for the Monero signal engine.
 *
 *   node --experimental-strip-types --import ./test/alias-register.mjs scripts/signals-backtest.ts
 *   node --experimental-strip-types --import ./test/alias-register.mjs scripts/signals-backtest.ts --grid
 *
 * Data: scripts/fixtures/<asset>-usd-daily.json.
 *   --btc is the same as --asset=btc. The default asset is xmr.
 * XMR: Yahoo Finance daily XMR-USD from 2017-11-09 through 2024-12-23, then Kraken
 * public XMRUSD daily OHLC through 2026-12-13. The 2026-12-14 session was still
 * open when the file was saved, so it is not included.
 * BTC: Yahoo Finance daily BTC-USD from 2014-09-17 through 2024-12-24, then Kraken
 * public XXBTZUSD daily OHLC through 2026-12-14. The 2026-12-15 session is omitted.
 * Other coins: Yahoo Finance daily through the day before that coin's Kraken
 * window, then Kraken public OHLC through 2026-12-15. The in-progress session
 * is omitted. No API key is read.
 * ZANO: Yahoo Finance daily ZANO-USD only. Kraken has no ZANO pair, and the
 * public CoinGecko history call stops at 365 days.
 *
 * Train (parameters may be chosen here): 2019-01-01 through 2024-12-31.
 * Validation (reported once, not used to pick a candidate): 2025-01-01 through 2026-12-13.
 * Bars before 2019 only warm the indicators and the long/flat position.
 *
 * A call is long after BUY until SELL. HOLD keeps the position. Nothing is short.
 * A hit is the close `horizon` bars later. The overlapping hit rate counts every
 * bar, which is what the page replay shows. The sparse hit rate keeps one call
 * per horizon so the same move is not counted twice. Fees are not included.
 *
 * --grid ranks candidates on the train window only, then prints the winner's
 * validation once. It does not walk down the list if validation disappoints.
 */
import { readFileSync } from 'node:fs'
import { fitHitBands, lookupHit, type FitCall, type HitBand } from '../src/lib/signals/calibration.ts'
import { evaluateWindow, windowSparseCalls, type EvalPoint, type WindowReport } from '../src/lib/signals/evaluate.ts'
import { ema } from '../src/lib/signals/indicators.ts'
import { ACTIVE_POLICY, LEGACY_POLICY, type SignalPolicy } from '../src/lib/signals/policy.ts'
import { TIMEFRAME, type RiskId, type TimeframeId } from '../src/lib/signals/profiles.ts'
import { signalSeries } from '../src/lib/signals/score.ts'
import type { SignalAssetId } from '../src/lib/signals/asset.ts'
import type { Candle, SignalSide } from '../src/lib/signals/types.ts'

function assetArg(): SignalAssetId {
  if (process.argv.includes('--btc')) return 'btc'
  const named = process.argv.find(arg => arg.startsWith('--asset='))
  const id = named?.slice('--asset='.length)
  if (id === 'xmr' || id === 'zano' || id === 'btc' || id === 'eth' || id === 'ltc' || id === 'bch' || id === 'doge' || id === 'avax' || id === 'bnb' || id === 'atom' || id === 'rune' || id === 'xrp' || id === 'sol' || id === 'trx') {
    return id
  }
  return 'xmr'
}

const ASSET: SignalAssetId = assetArg()

const TRAIN_FROM = Date.parse('2019-01-01T00:00:00Z')
const VALID_FROM = Date.parse('2025-01-01T00:00:00Z')
const VALID_TO = Date.parse('2026-12-15T00:00:00Z')

type Row = {
  name: string
  train: WindowReport
  validate: WindowReport
}

function loadCandles(): Candle[] {
  const file = new URL(`./fixtures/${ASSET}-usd-daily.json`, import.meta.url)
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as { candles?: Candle[] }
  if (!Array.isArray(parsed.candles) || parsed.candles.length < 500) throw new Error(`${ASSET.toUpperCase()} fixture is missing candles`)
  return parsed.candles
}

function pointsFor(candles: Candle[], policy: SignalPolicy, timeframe: TimeframeId, risk: RiskId, calibrate = true): EvalPoint[] {
  const series = signalSeries({ candles, risk, timeframe, policy, stale: false, calibrate, asset: ASSET })
  return candles.map((candle, index) => {
    const reading = series[index]
    return {
      t: candle.t,
      close: candle.c,
      signal: reading?.signal ?? 'HOLD',
      score: reading?.score ?? 0,
      confidence: reading?.confidence ?? 50,
      trend: reading?.trending ?? false
    }
  })
}

function emaPoints(candles: Candle[], fast: number, slow: number): EvalPoint[] {
  const closes = candles.map(candle => candle.c)
  const fastEma = ema(closes, fast)
  const slowEma = ema(closes, slow)
  return candles.map((candle, index) => {
    const a = fastEma[index]
    const b = slowEma[index]
    let signal: SignalSide = 'HOLD'
    if (a !== null && b !== null && a > b) signal = 'BUY'
    else if (a !== null && b !== null && a < b) signal = 'SELL'
    return { t: candle.t, close: candle.c, signal, score: 0, confidence: 50, trend: false }
  })
}

function holdPoints(candles: Candle[]): EvalPoint[] {
  return candles.map(candle => ({ t: candle.t, close: candle.c, signal: 'BUY', score: 0, confidence: 50, trend: false }))
}

function measure(points: EvalPoint[], timeframe: TimeframeId, from: number, to: number): WindowReport {
  return evaluateWindow(points, { from, to, horizon: TIMEFRAME[timeframe].horizon })
}

function num(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return value.toFixed(digits)
}

function describe(policy: SignalPolicy): string {
  const trend = policy.trendAdx > 0 ? ` adx ${policy.trendAdx}/${policy.rangeAdx} pad ${policy.rangePad} rsi ${policy.rsiFollowsTrend ? 'follow' : 'raw'} ema ${policy.fadeEmaInRange ? 'half' : 'full'}` : ' no trend filter'
  return `confirm ${policy.confirmBars}, threshold +${policy.thresholdPad}, ${policy.impulse},${trend}`
}

function candidates(): SignalPolicy[] {
  const out: SignalPolicy[] = []
  const confirms = [1, 2, 3]
  const pads = [0, 4, 8]
  const impulses: SignalPolicy['impulse'][] = ['binary', 'scaled']
  for (const confirmBars of confirms) {
    for (const thresholdPad of pads) {
      for (const impulse of impulses) {
        out.push({ ...LEGACY_POLICY, confirmBars, thresholdPad, impulse, trendAdx: 0 })
        for (const trendAdx of [22, 25]) {
          for (const rangeAdx of [18, 20]) {
            for (const rangePad of [0, 8]) {
              for (const rsiFollowsTrend of [false, true]) {
                for (const fadeEmaInRange of [false, true]) {
                  out.push({
                    confirmBars,
                    thresholdPad,
                    trendAdx,
                    rangeAdx,
                    rangePad,
                    rsiFollowsTrend,
                    fadeEmaInRange,
                    impulse
                  })
                }
              }
            }
          }
        }
      }
    }
  }
  return out
}

function eligible(train: WindowReport, legacy: WindowReport, position: WindowReport | null, legacyPosition: WindowReport | null): number | null {
  if (train.hitRate === null || legacy.hitRate === null || train.strategyReturn === null || legacy.strategyReturn === null) return null
  if (train.maxDrawdown === null || legacy.maxDrawdown === null || legacy.flips <= 0) return null
  if (train.sparseHitRate === null || legacy.sparseHitRate === null) return null
  if (train.flips > legacy.flips * 0.85) return null
  if (train.sparseHitRate < legacy.sparseHitRate - 4) return null
  if (train.calls < 80 || train.calls < legacy.calls * 0.25) return null
  if (train.sparseCalls < 40) return null
  if (train.maxDrawdown > legacy.maxDrawdown + 5) return null
  if (train.strategyReturn < legacy.strategyReturn - 15) return null
  if (position && legacyPosition && position.sparseHitRate !== null && legacyPosition.sparseHitRate !== null) {
    if (position.sparseHitRate < legacyPosition.sparseHitRate - 4) return null
    if (legacyPosition.flips > 0 && position.flips > legacyPosition.flips) return null
    if (position.calls < 20) return null
  }
  const flipCut = 1 - train.flips / legacy.flips
  const ddWorse = Math.max(0, train.maxDrawdown - legacy.maxDrawdown)
  return train.sparseHitRate - legacy.sparseHitRate + 12 * flipCut + 0.02 * (train.strategyReturn - legacy.strategyReturn) - 0.4 * ddWorse
}

function validationOk(trainWinner: WindowReport, legacy: WindowReport): boolean {
  if (trainWinner.sparseHitRate === null || legacy.sparseHitRate === null) return false
  if (trainWinner.strategyReturn === null || legacy.strategyReturn === null) return false
  if (trainWinner.maxDrawdown === null || legacy.maxDrawdown === null || legacy.flips <= 0) return false
  if (trainWinner.flips > legacy.flips * 0.9) return false
  if (trainWinner.sparseHitRate < legacy.sparseHitRate - 4) return false
  if (trainWinner.maxDrawdown > legacy.maxDrawdown + 5) return false
  if (trainWinner.strategyReturn < legacy.strategyReturn - 15) return false
  return true
}

function line(name: string, report: WindowReport): string {
  return `| ${name} | ${num(report.hitRate)}% | ${num(report.sparseHitRate)}% (${report.sparseCalls}) | ${report.flips} | ${num(report.strategyReturn)}% | ${num(report.buyHoldReturn)}% | ${num(report.excessReturn)} | ${num(report.maxDrawdown)}% | ${num(report.buyHoldDrawdown)}% | ${num(report.timeInMarket === null ? null : report.timeInMarket * 100, 0)}% | ${num(report.confidenceEce, 3)} |`
}

function table(rows: Row[], which: 'train' | 'validate'): string {
  const head = '| Engine | Hit rate | Sparse hit rate | Flips | Strategy return | Buy & hold | Excess | Max DD | Buy & hold DD | Time in market | ECE |'
  const rule = '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'
  return [head, rule, ...rows.map(row => line(row.name, which === 'train' ? row.train : row.validate))].join('\n')
}

function withConfidence(points: EvalPoint[], bands: HitBand[]): EvalPoint[] {
  return points.map(point => {
    if (point.signal !== 'BUY' && point.signal !== 'SELL') return point
    const band = lookupHit(bands, Math.abs(point.score), point.trend)
    if (!band) return point
    const confidence = Math.max(8, Math.min(90, Math.round(band.hit * 100)))
    return { ...point, confidence }
  })
}

function fitRows(points: EvalPoint[], timeframe: TimeframeId): FitCall[] {
  return windowSparseCalls(points, { from: TRAIN_FROM, to: VALID_FROM, horizon: TIMEFRAME[timeframe].horizon }).map(call => ({
    score: call.score,
    trend: call.trend,
    hit: call.hit,
    signal: call.signal
  }))
}

function main() {
  const candles = loadCandles()
  const first = new Date(candles[0]?.t ?? 0).toISOString().slice(0, 10)
  const last = new Date(candles[candles.length - 1]?.t ?? 0).toISOString().slice(0, 10)
  const validEnd = new Date(Math.min(candles[candles.length - 1]?.t ?? 0, VALID_TO - 1)).toISOString().slice(0, 10)
  console.log(`Bars ${candles.length} ${first} → ${last} (${ASSET.toUpperCase()})`)
  console.log(`Train 2019-01-01 → 2024-12-31. Validation 2025-01-01 → ${validEnd}. Fees excluded. Long or flat, no short.`)

  const legacySwing = pointsFor(candles, LEGACY_POLICY, 'swing', 'normal')
  const legacyTrain = measure(legacySwing, 'swing', TRAIN_FROM, VALID_FROM)
  const legacyPosition = pointsFor(candles, LEGACY_POLICY, 'position', 'normal')
  const legacyPositionTrain = measure(legacyPosition, 'position', TRAIN_FROM, VALID_FROM)
  console.log(
    `Legacy swing train: hit ${num(legacyTrain.hitRate)}% sparse ${num(legacyTrain.sparseHitRate)}% flips ${legacyTrain.flips} return ${num(legacyTrain.strategyReturn)}% dd ${num(legacyTrain.maxDrawdown)}% calls ${legacyTrain.calls}`
  )

  let chosen = ACTIVE_POLICY
  if (process.argv.includes('--grid')) {
    const list = candidates()
    console.log(`Grid ${list.length} candidates, ranked on train only.`)
    const ranked: { policy: SignalPolicy; score: number; train: WindowReport }[] = []
    for (const policy of list) {
      const train = measure(pointsFor(candles, policy, 'swing', 'normal'), 'swing', TRAIN_FROM, VALID_FROM)
      const score = eligible(train, legacyTrain, null, null)
      if (score === null) continue
      ranked.push({ policy, score, train })
    }
    ranked.sort((a, b) => b.score - a.score)
    console.log(`Swing-eligible ${ranked.length}. Walking from the top until one also passes the position train gate.`)
    let best: { policy: SignalPolicy; score: number; train: WindowReport } | null = null
    let logged = 0
    for (const row of ranked) {
      const position = measure(pointsFor(candles, row.policy, 'position', 'normal'), 'position', TRAIN_FROM, VALID_FROM)
      const score = eligible(row.train, legacyTrain, position, legacyPositionTrain)
      if (score === null) continue
      if (logged < 8) {
        logged += 1
        console.log(`train ${score.toFixed(2)} | ${describe(row.policy)} | sparse ${num(row.train.sparseHitRate)} flips ${row.train.flips} ret ${num(row.train.strategyReturn)} dd ${num(row.train.maxDrawdown)}`)
      }
      best = { policy: row.policy, score, train: row.train }
      break
    }
    if (!best) {
      console.log('No candidate cleared the train gates. Active policy stays legacy.')
      chosen = LEGACY_POLICY
    } else {
      const validate = measure(pointsFor(candles, best.policy, 'swing', 'normal'), 'swing', VALID_FROM, VALID_TO)
      const legacyValidate = measure(legacySwing, 'swing', VALID_FROM, VALID_TO)
      console.log(`Winner on train: ${describe(best.policy)}`)
      console.log(`Validation check (not used to rank): flips ${validate.flips} vs ${legacyValidate.flips}, sparse ${num(validate.sparseHitRate)} vs ${num(legacyValidate.sparseHitRate)}, return ${num(validate.strategyReturn)} vs ${num(legacyValidate.strategyReturn)}, dd ${num(validate.maxDrawdown)} vs ${num(legacyValidate.maxDrawdown)}`)
      if (!validationOk(validate, legacyValidate)) {
        console.log('Winner failed the held-out check. Active policy stays legacy.')
        chosen = LEGACY_POLICY
      } else {
        console.log('Winner passed the held-out check.')
        console.log(JSON.stringify(best.policy))
        chosen = best.policy
      }
    }
  }

  const risks: RiskId[] = ['conservative', 'normal', 'aggressive']
  const frames: TimeframeId[] = ['swing', 'position']
  const rows: Row[] = []
  const bandDump: Record<string, HitBand[]> = {}
  for (const timeframe of frames) {
    for (const risk of risks) {
      const before = pointsFor(candles, LEGACY_POLICY, timeframe, risk, false)
      const after = pointsFor(candles, chosen, timeframe, risk, true)
      const name = `${timeframe} ${risk}`
      rows.push({
        name: `${name} before`,
        train: measure(before, timeframe, TRAIN_FROM, VALID_FROM),
        validate: measure(before, timeframe, VALID_FROM, VALID_TO)
      })
      rows.push({
        name: `${name} after`,
        train: measure(after, timeframe, TRAIN_FROM, VALID_FROM),
        validate: measure(after, timeframe, VALID_FROM, VALID_TO)
      })
      const fitted = fitHitBands(fitRows(after, timeframe))
      if (fitted.length) {
        bandDump[`${timeframe}.${risk}`] = fitted
        const calibrated = withConfidence(before, fitted)
        rows.push({
          name: `${name} active calibrated`,
          train: measure(calibrated, timeframe, TRAIN_FROM, VALID_FROM),
          validate: measure(calibrated, timeframe, VALID_FROM, VALID_TO)
        })
      }
    }
    const profile = TIMEFRAME[timeframe]
    const cross = emaPoints(candles, profile.emaFast, profile.emaSlow)
    rows.push({
      name: `${timeframe} EMA cross`,
      train: measure(cross, timeframe, TRAIN_FROM, VALID_FROM),
      validate: measure(cross, timeframe, VALID_FROM, VALID_TO)
    })
  }
  const held = holdPoints(candles)
  rows.push({
    name: 'buy and hold',
    train: measure(held, 'swing', TRAIN_FROM, VALID_FROM),
    validate: measure(held, 'swing', VALID_FROM, VALID_TO)
  })

  console.log('\nTrain')
  console.log(table(rows, 'train'))
  console.log('\nValidation (held out)')
  console.log(table(rows, 'validate'))
  console.log('\nCalibration bands fit on train sparse calls of the active policy')
  console.log(JSON.stringify(bandDump))
  console.log('\nSUMMARY')
  for (const row of rows) {
    if (!row.name.startsWith('swing normal') && !row.name.startsWith('position ')) continue
    if (row.name.includes('after') && !row.name.includes('calibrated')) continue
    const report = row.validate
    console.log(
      [ASSET, row.name, num(report.sparseHitRate), report.sparseCalls, report.flips, num(report.strategyReturn), num(report.buyHoldReturn), num(report.excessReturn), num(report.maxDrawdown), num(report.confidenceEce, 3)].join('\t')
    )
  }
}

main()
