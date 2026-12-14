/**
 * Knobs the offline backtest is allowed to turn. The live page uses ACTIVE_POLICY.
 * LEGACY_POLICY is the scorer as it shipped before that tuning, kept so the
 * backtest can print an honest before column.
 */
export type ImpulseMode = 'binary' | 'scaled'

export type SignalPolicy = {
  /** Consecutive closes the raw call must agree before the published call changes. */
  confirmBars: number
  /** Added to the buy line and subtracted from the sell line. */
  thresholdPad: number
  /**
   * ADX at or above this is a trend. 0 leaves the trend filter off, which is the
   * legacy behavior: RSI extremes and the EMA spread always use their full points.
   */
  trendAdx: number
  /** ADX below this is a range. Used only when trendAdx is above 0. */
  rangeAdx: number
  /** Extra distance from zero required to leave hold while ADX says range. */
  rangePad: number
  /** In a trend, an RSI extreme that fights the trend adds no points. */
  rsiFollowsTrend: boolean
  /** In a range, the fast/slow average spread is worth half its points. */
  fadeEmaInRange: boolean
  /** binary: a green day is always +5. scaled: the points follow the size of the move. */
  impulse: ImpulseMode
}

export const LEGACY_POLICY: SignalPolicy = {
  confirmBars: 1,
  thresholdPad: 0,
  trendAdx: 0,
  rangeAdx: 20,
  rangePad: 0,
  rsiFollowsTrend: false,
  fadeEmaInRange: false,
  impulse: 'binary'
}

/**
 * Call rules stay on the legacy policy. A 594-candidate search on 2019–2024
 * preferred stricter thresholds, two-bar confirmation, scaled day/week points,
 * and an ADX range pad. That candidate cut flips on 2025–2026 but gave back
 * too much return versus the legacy book, so it was not adopted.
 * See scripts/signals-backtest.ts.
 */
export const ACTIVE_POLICY: SignalPolicy = { ...LEGACY_POLICY }

export function policyUsesTrend(policy: SignalPolicy): boolean {
  return policy.trendAdx > 0 && (policy.rsiFollowsTrend || policy.fadeEmaInRange || policy.rangePad > 0)
}

export function samePolicy(a: SignalPolicy, b: SignalPolicy): boolean {
  return (
    a.confirmBars === b.confirmBars &&
    a.thresholdPad === b.thresholdPad &&
    a.trendAdx === b.trendAdx &&
    a.rangeAdx === b.rangeAdx &&
    a.rangePad === b.rangePad &&
    a.rsiFollowsTrend === b.rsiFollowsTrend &&
    a.fadeEmaInRange === b.fadeEmaInRange &&
    a.impulse === b.impulse
  )
}
