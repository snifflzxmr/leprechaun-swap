import { signalAsset, type SignalAssetId } from '@/lib/signals/asset'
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

/**
 * Hit-rate tables for coins other than XMR and BTC, fit on each coin's USD
 * series with the same bins, shrinkage, and train window as CALIBRATION.
 * Base reads the Ether table through calibrateAs. An empty table keeps the
 * agreement gauge. ZANO is fit on Yahoo Finance ZANO-USD daily from
 * 2020-01-17. Kraken has no ZANO pair, and the public CoinGecko history
 * call stops at 365 days.
 */
export const LISTED_CALIBRATION: Partial<Record<SignalAssetId, CalibrationTable>> = {
  eth: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4878048780487805, calls: 74 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5300546448087432, calls: 175 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5175097276264592, calls: 249 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5172413793103449, calls: 108 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5119047619047619, calls: 160 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5105633802816901, calls: 276 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.6, calls: 52 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.532608695652174, calls: 84 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.49101796407185627, calls: 159 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5247524752475248, calls: 295 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4878048780487805, calls: 33 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5753424657534246, calls: 65 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5471698113207547, calls: 98 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4888888888888889, calls: 37 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.49295774647887325, calls: 63 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4954954954954955, calls: 103 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.625, calls: 16 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4722222222222222, calls: 28 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4857142857142857, calls: 62 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5087719298245614, calls: 106 },
      ],
    },
  },
  ltc: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4111111111111111, calls: 82 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5185185185185185, calls: 154 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.47950819672131145, calls: 236 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.46956521739130436, calls: 107 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4810126582278481, calls: 150 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4763636363636364, calls: 267 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.5483870967741935, calls: 54 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4742268041237113, calls: 89 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.487012987012987, calls: 146 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.494949494949495, calls: 289 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.48936170212765956, calls: 39 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4626865671641791, calls: 59 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4716981132075472, calls: 98 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.48214285714285715, calls: 48 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4426229508196721, calls: 53 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.45535714285714285, calls: 104 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.5185185185185185, calls: 19 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.525, calls: 32 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4603174603174603, calls: 55 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.49122807017543857, calls: 106 },
      ],
    },
  },
  bch: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5, calls: 84 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.44666666666666666, calls: 142 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4658119658119658, calls: 226 },
      ],
      normal: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.47619047619047616, calls: 13 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.52, calls: 117 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4755244755244755, calls: 135 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4945054945054945, calls: 265 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.5116279069767442, calls: 78 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5058823529411764, calls: 77 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.43356643356643354, calls: 135 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.47315436241610737, calls: 290 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.391304347826087, calls: 38 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.515625, calls: 56 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.46078431372549017, calls: 94 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4, calls: 42 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4925373134328358, calls: 59 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.45535714285714285, calls: 104 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.46153846153846156, calls: 18 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.475, calls: 32 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4603174603174603, calls: 55 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.46017699115044247, calls: 105 },
      ],
    },
  },
  doge: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.40229885057471265, calls: 79 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.47651006711409394, calls: 141 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4473684210526316, calls: 220 },
      ],
      normal: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.35, calls: 12 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5087719298245614, calls: 106 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4375, calls: 136 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4580152671755725, calls: 254 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.5063291139240507, calls: 71 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5955056179775281, calls: 81 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.45323741007194246, calls: 131 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5085910652920962, calls: 283 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4666666666666667, calls: 37 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4838709677419355, calls: 54 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.47474747474747475, calls: 91 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4067796610169492, calls: 51 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5370370370370371, calls: 46 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4672897196261682, calls: 99 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.53125, calls: 24 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4, calls: 27 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5161290322580645, calls: 54 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.48672566371681414, calls: 105 },
      ],
    },
  },
  avax: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5636363636363636, calls: 47 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5648854961832062, calls: 123 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5674157303370787, calls: 170 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5641025641025641, calls: 70 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.536, calls: 117 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5454545454545454, calls: 190 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.5, calls: 32 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4827586206896552, calls: 50 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5581395348837209, calls: 121 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5308056872037915, calls: 203 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5454545454545454, calls: 25 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5, calls: 42 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.52, calls: 67 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5151515151515151, calls: 25 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.48, calls: 42 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4936708860759494, calls: 71 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.4583333333333333, calls: 16 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.45, calls: 12 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5849056603773585, calls: 45 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5308641975308642, calls: 73 },
      ],
    },
  },
  bnb: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.42696629213483145, calls: 81 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.573170731707317, calls: 156 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5224489795918368, calls: 237 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.45217391304347826, calls: 107 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.525, calls: 152 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4981684981684982, calls: 265 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.4782608695652174, calls: 61 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.43373493975903615, calls: 75 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5481927710843374, calls: 158 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5033112582781457, calls: 294 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4, calls: 27 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5512820512820513, calls: 70 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5047619047619047, calls: 97 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.42, calls: 42 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5, calls: 58 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.45454545454545453, calls: 102 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.48148148148148145, calls: 19 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5135135135135135, calls: 29 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5522388059701493, calls: 59 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5304347826086957, calls: 107 },
      ],
    },
  },
  atom: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.43956043956043955, calls: 83 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.48466257668711654, calls: 155 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.46747967479674796, calls: 238 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4918032786885246, calls: 114 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5128205128205128, calls: 148 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5107913669064749, calls: 270 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.453125, calls: 56 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4523809523809524, calls: 76 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5341614906832298, calls: 153 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4948805460750853, calls: 285 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.45, calls: 32 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.47058823529411764, calls: 60 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.46, calls: 92 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5348837209302325, calls: 35 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4375, calls: 56 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4672897196261682, calls: 99 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.375, calls: 16 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5, calls: 34 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4745762711864407, calls: 51 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.45871559633027525, calls: 101 },
      ],
    },
  },
  rune: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5352112676056338, calls: 63 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5214723926380368, calls: 155 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5265486725663717, calls: 218 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5876288659793815, calls: 89 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5121951219512195, calls: 156 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5346153846153846, calls: 252 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.4318181818181818, calls: 36 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5060240963855421, calls: 75 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5493827160493827, calls: 154 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5201465201465202, calls: 265 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5625, calls: 24 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5074626865671642, calls: 59 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5274725274725275, calls: 83 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5, calls: 40 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5081967213114754, calls: 53 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.504950495049505, calls: 93 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.55, calls: 12 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.6111111111111112, calls: 28 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5555555555555556, calls: 55 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5825242718446602, calls: 95 },
      ],
    },
  },
  xrp: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5057471264367817, calls: 79 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4589041095890411, calls: 138 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.47555555555555556, calls: 217 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5114503816793893, calls: 123 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.4326241134751773, calls: 133 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.46153846153846156, calls: 265 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.373134328358209, calls: 59 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5181818181818182, calls: 102 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.43884892086330934, calls: 131 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.45, calls: 292 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4782608695652174, calls: 38 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.42857142857142855, calls: 55 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.44554455445544555, calls: 93 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.46551724137931033, calls: 50 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.43103448275862066, calls: 50 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.43243243243243246, calls: 103 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.391304347826087, calls: 15 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4782608695652174, calls: 38 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.45, calls: 52 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.4424778761061947, calls: 105 },
      ],
    },
  },
  sol: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5666666666666667, calls: 52 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5255474452554745, calls: 129 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5396825396825397, calls: 181 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.41379310344827586, calls: 79 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5179856115107914, calls: 131 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.47533632286995514, calls: 215 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.4489795918367347, calls: 41 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4090909090909091, calls: 58 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5441176470588235, calls: 128 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.48936170212765956, calls: 227 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.46875, calls: 24 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.559322033898305, calls: 51 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5301204819277109, calls: 75 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4838709677419355, calls: 23 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.6129032258064516, calls: 54 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5730337078651685, calls: 81 },
      ],
      aggressive: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5925925925925926, calls: 19 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5833333333333334, calls: 52 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5777777777777777, calls: 82 },
      ],
    },
  },
  trx: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5102040816326531, calls: 90 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.49693251533742333, calls: 155 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5019762845849802, calls: 245 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5, calls: 120 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5032258064516129, calls: 147 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5070921985815603, calls: 274 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.4576271186440678, calls: 51 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5454545454545454, calls: 91 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5031446540880503, calls: 151 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5083056478405316, calls: 293 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5454545454545454, calls: 25 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5365853658536586, calls: 74 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5420560747663551, calls: 99 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.4888888888888889, calls: 37 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5135135135135135, calls: 66 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.504424778761062, calls: 105 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.6363636363636364, calls: 14 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.3888888888888889, calls: 28 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5205479452054794, calls: 65 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5043478260869565, calls: 107 },
      ],
    },
  },
  zano: {
    swing: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.47619047619047616, calls: 55 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5579710144927537, calls: 130 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.533678756476684, calls: 185 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5357142857142857, calls: 76 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5190839694656488, calls: 123 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5280373831775701, calls: 206 },
      ],
      aggressive: [
        { trend: false, minAbs: 0, maxAbs: 25, hit: 0.5675675675675675, calls: 29 },
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.5373134328358209, calls: 59 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5241379310344828, calls: 137 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5364806866952789, calls: 225 },
      ],
    },
    position: {
      conservative: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.6896551724137931, calls: 21 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.6229508196721312, calls: 53 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.6585365853658537, calls: 74 },
      ],
      normal: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.59375, calls: 24 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.6349206349206349, calls: 55 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.625, calls: 80 },
      ],
      aggressive: [
        { trend: false, minAbs: 25, maxAbs: 45, hit: 0.6, calls: 17 },
        { trend: false, minAbs: 45, maxAbs: 101, hit: 0.5714285714285714, calls: 55 },
        { trend: false, minAbs: 0, maxAbs: 101, hit: 0.5494505494505495, calls: 83 },
      ],
    },
  },
}

export function calibrationFor(asset: SignalAssetId = 'xmr'): CalibrationTable {
  if (asset === 'btc') return BTC_CALIBRATION
  if (asset === 'xmr') return CALIBRATION
  const linked = signalAsset(asset).calibrateAs
  if (linked && linked !== asset) return calibrationFor(linked)
  return LISTED_CALIBRATION[asset] ?? {}
}

export function calibrationPair(asset: SignalAssetId = 'xmr'): string {
  if (asset === 'btc') return 'BTC-USD'
  if (asset === 'xmr') return 'XMR-USD'
  const linked = signalAsset(asset).calibrateAs
  if (linked && linked !== asset) return calibrationPair(linked)
  return signalAsset(asset).pairLabel
}

/** True when swing or position has a counted hit-rate table for this coin. */
export function hasHitRate(asset: SignalAssetId = 'xmr'): boolean {
  const table = calibrationFor(asset)
  const swing = table.swing ? Object.keys(table.swing).length : 0
  const position = table.position ? Object.keys(table.position).length : 0
  return swing + position > 0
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
