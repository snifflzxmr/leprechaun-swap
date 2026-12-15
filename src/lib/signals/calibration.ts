import type { SignalAssetId } from '@/lib/signals/asset'
import type { RiskId, TimeframeId } from '@/lib/signals/profiles'
import type { SignalSide } from '@/lib/signals/types'

/**
 * Hit-rate bands fit on the training window only (2019-01-01 through
 * 2024-12-31), once per asset. A call is one directional reading, then the
 * next call is at least one horizon later, so the same move is not counted
 * twice. Rates are shrunk toward 50% with eight prior calls. Empty tables
 * mean the page keeps the older agreement gauge for that timeframe.
 * XMR bands stay the Monero fit. BTC bands are the same fit on BTC-USD.
 */
export const CALIBRATION_WINDOW = '2019-01-01 through 2024-12-31'

export type HitBand = {
  trend: boolean
  minAbs: number
  maxAbs: number
  /** Shrunk hit rate, between 0 and 1. */
  hit: number
  calls: number
}

export type CalibrationTable = Partial<Record<TimeframeId, Partial<Record<RiskId, HitBand[]>>>>

export const CALIBRATION: CalibrationTable = {
  swing: {
    conservative: [
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5, calls: 88 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.46938775510204084, calls: 139 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4808510638297872, calls: 227 }
    ],
    normal: [
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4351145038167939, calls: 123 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4861111111111111, calls: 136 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4581818181818182, calls: 267 }
    ],
    aggressive: [
      { trend: false, minAbs: 0, maxAbs: 25, hit: 0.45714285714285713, calls: 62 },
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4421052631578947, calls: 87 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5068493150684932, calls: 138 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4745762711864407, calls: 287 }
    ]
  },
  position: {
    conservative: [
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.41304347826086957, calls: 38 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4262295081967213, calls: 53 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.41414141414141414, calls: 91 }
    ],
    normal: [
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.32786885245901637, calls: 53 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5272727272727272, calls: 47 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.42201834862385323, calls: 101 }
    ],
    aggressive: [
      { trend: false, minAbs: 0, maxAbs: 25, hit: 0.4166666666666667, calls: 28 },
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.3076923076923077, calls: 31 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5, calls: 48 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.40869565217391307, calls: 107 }
    ]
  }
}

/** Same bins and shrinkage as CALIBRATION, counted on BTC-USD instead of XMR-USD. */
export const BTC_CALIBRATION: CalibrationTable = {
  swing: {
    conservative: [
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5227272727272727, calls: 80 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5287356321839081, calls: 166 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5275590551181102, calls: 246 }
    ],
    normal: [
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.47692307692307695, calls: 122 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5833333333333334, calls: 148 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5422535211267606, calls: 276 }
    ],
    aggressive: [
      { trend: false, minAbs: 0, maxAbs: 25, hit: 0.5208333333333334, calls: 40 },
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5436893203883495, calls: 95 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5481927710843374, calls: 158 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5448504983388704, calls: 293 }
    ]
  },
  position: {
    conservative: [
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5454545454545454, calls: 25 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.47435897435897434, calls: 70 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.49514563106796117, calls: 95 }
    ],
    normal: [
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5, calls: 40 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5797101449275363, calls: 61 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5405405405405406, calls: 103 }
    ],
    aggressive: [
      { trend: false, minAbs: 0, maxAbs: 25, hit: 0.4444444444444444, calls: 19 },
      { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5555555555555556, calls: 28 },
      { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4852941176470588, calls: 60 },
      { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4956521739130435, calls: 107 }
    ]
  }
}

export function calibrationFor(asset: SignalAssetId = 'xmr'): CalibrationTable {
  return asset === 'btc' ? BTC_CALIBRATION : CALIBRATION
}

export function calibrationPair(asset: SignalAssetId = 'xmr'): string {
  return asset === 'btc' ? 'BTC-USD' : 'XMR-USD'
}

const BINS = [0, 25, 45, 101]
const MIN_CALLS = 12
const PRIOR = 8
const PRIOR_RATE = 0.5

export type FitCall = {
  score: number
  trend: boolean
  hit: boolean
  signal: SignalSide
}

export function shrinkHit(hits: number, calls: number): number {
  if (calls <= 0) return PRIOR_RATE
  return (hits + PRIOR * PRIOR_RATE) / (calls + PRIOR)
}

/** Specific score bands, plus a trend/range fallback when a bin is thin. */
export function fitHitBands(calls: FitCall[]): HitBand[] {
  const directional = calls.filter(call => call.signal === 'BUY' || call.signal === 'SELL')
  const bands: HitBand[] = []
  for (const trend of [false, true]) {
    const group = directional.filter(call => call.trend === trend)
    for (let i = 0; i < BINS.length - 1; i++) {
      const minAbs = BINS[i] ?? 0
      const maxAbs = BINS[i + 1] ?? 101
      const rows = group.filter(call => {
        const abs = Math.abs(call.score)
        return abs >= minAbs && abs < maxAbs
      })
      if (rows.length < MIN_CALLS) continue
      const hits = rows.filter(call => call.hit).length
      bands.push({ trend, minAbs, maxAbs, hit: shrinkHit(hits, rows.length), calls: rows.length })
    }
    if (group.length >= MIN_CALLS) {
      const hits = group.filter(call => call.hit).length
      bands.push({ trend, minAbs: 0, maxAbs: 101, hit: shrinkHit(hits, group.length), calls: group.length })
    }
  }
  return bands
}

export function lookupHit(bands: HitBand[] | undefined, absScore: number, trend: boolean): HitBand | null {
  if (!bands?.length) return null
  const matching = bands.filter(band => band.trend === trend && absScore >= band.minAbs && absScore < band.maxAbs)
  if (!matching.length && trend) return lookupHit(bands, absScore, false)
  if (!matching.length) return null
  matching.sort((a, b) => a.maxAbs - a.minAbs - (b.maxAbs - b.minAbs))
  return matching[0] ?? null
}
