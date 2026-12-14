import type { SignalSide } from '@/lib/signals/types'

/** One bar of a causal signal walk. `horizon` steps are positions in this array. */
export type EvalPoint = {
  t: number
  close: number
  signal: SignalSide
  score: number
  confidence: number
  trend: boolean
}

export type SparseCall = {
  index: number
  signal: 'BUY' | 'SELL'
  score: number
  confidence: number
  trend: boolean
  hit: boolean
}

export type WindowReport = {
  from: number
  to: number
  bars: number
  buys: number
  sells: number
  holds: number
  hits: number
  calls: number
  /** Every directional bar whose future close is still inside the window. Matches the page replay. */
  hitRate: number | null
  /** Same rule, keeping a call only every `horizon` bars so one move is not counted many times. */
  sparseHitRate: number | null
  sparseCalls: number
  flips: number
  positionFlips: number
  /** Percent. Long after a buy until a sell. Hold keeps the position. Flat until the first buy. */
  strategyReturn: number | null
  buyHoldReturn: number | null
  /** Strategy return minus buy-and-hold, in percentage points. */
  excessReturn: number | null
  /** Positive percent. Peak-to-trough of the long-or-flat equity. */
  maxDrawdown: number | null
  buyHoldDrawdown: number | null
  /** Share of the counted moves that were long. */
  timeInMarket: number | null
  /** Mean absolute gap between confidence and the sparse hit rate, by confidence bin. */
  confidenceEce: number | null
  confidenceBrier: number | null
}

function nextPosition(position: 0 | 1, signal: SignalSide): 0 | 1 {
  if (signal === 'BUY') return 1
  if (signal === 'SELL') return 0
  return position
}

function drawdown(equity: number, peak: number): number {
  if (!(peak > 0)) return 0
  return Math.max(0, 1 - equity / peak)
}

/**
 * Scores a window without looking past `to`. Position is warmed on earlier
 * bars so the first in-window close already knows whether it is long.
 * The move from close i to close i+1 uses the call at i.
 * Fees and slippage are not included.
 */
export function evaluateWindow(points: EvalPoint[], input: { from: number; to: number; horizon: number }): WindowReport {
  const horizon = Math.max(1, Math.floor(input.horizon))
  let warmed: 0 | 1 = 0
  const inside: number[] = []
  for (let i = 0; i < points.length; i++) {
    const point = points[i]
    if (!point || !(point.close > 0)) continue
    if (point.t < input.from) {
      warmed = nextPosition(warmed, point.signal)
      continue
    }
    if (point.t >= input.to) break
    inside.push(i)
  }

  let position = warmed
  let equity = 1
  let peak = 1
  let maxDd = 0
  let bhEquity = 1
  let bhPeak = 1
  let bhDd = 0
  let longMoves = 0
  let moves = 0
  let positionFlips = 0
  let flips = 0
  let buys = 0
  let sells = 0
  let holds = 0
  let hits = 0
  let calls = 0

  for (let n = 0; n < inside.length; n++) {
    const index = inside[n] ?? 0
    const point = points[index]
    const prevIndex = n > 0 ? inside[n - 1] : undefined
    const prev = prevIndex !== undefined ? points[prevIndex] : undefined
    if (prev && point && prev.signal !== point.signal) flips += 1
    if (!point) continue
    const next = nextPosition(position, point.signal)
    if (next !== position) positionFlips += 1
    position = next
    const futureIndex = inside[n + 1]
    const future = futureIndex !== undefined ? points[futureIndex] : undefined
    if (future && point.close > 0 && future.close > 0) {
      const ret = future.close / point.close - 1
      equity *= 1 + position * ret
      peak = Math.max(peak, equity)
      maxDd = Math.max(maxDd, drawdown(equity, peak))
      bhEquity *= 1 + ret
      bhPeak = Math.max(bhPeak, bhEquity)
      bhDd = Math.max(bhDd, drawdown(bhEquity, bhPeak))
      moves += 1
      if (position === 1) longMoves += 1
    }
    if (point.signal === 'HOLD') {
      holds += 1
      continue
    }
    const later = points[index + horizon]
    if (!later || later.t >= input.to || !(later.close > 0)) continue
    const hit = point.signal === 'BUY' ? later.close > point.close : later.close < point.close
    if (hit) hits += 1
    if (point.signal === 'BUY') buys += 1
    else sells += 1
    calls += 1
  }

  const sparse = sparseCalls(points, inside, horizon, input.to)
  const sparseHits = sparse.filter(call => call.hit).length
  const bins = new Map<number, { n: number; p: number; y: number }>()
  let brier = 0
  for (const call of sparse) {
    const p = clamp01(call.confidence / 100)
    const y = call.hit ? 1 : 0
    brier += (p - y) * (p - y)
    const bin = p < 0.5 ? 0 : p < 0.6 ? 1 : p < 0.7 ? 2 : p < 0.8 ? 3 : 4
    const row = bins.get(bin) ?? { n: 0, p: 0, y: 0 }
    row.n += 1
    row.p += p
    row.y += y
    bins.set(bin, row)
  }
  let ece = 0
  if (sparse.length) {
    for (const row of bins.values()) ece += (row.n / sparse.length) * Math.abs(row.p / row.n - row.y / row.n)
  }

  const strategyReturn = moves ? (equity - 1) * 100 : null
  const buyHoldReturn = moves ? (bhEquity - 1) * 100 : null
  return {
    from: input.from,
    to: input.to,
    bars: inside.length,
    buys,
    sells,
    holds,
    hits,
    calls,
    hitRate: calls ? (100 * hits) / calls : null,
    sparseHitRate: sparse.length ? (100 * sparseHits) / sparse.length : null,
    sparseCalls: sparse.length,
    flips,
    positionFlips,
    strategyReturn,
    buyHoldReturn,
    excessReturn: strategyReturn !== null && buyHoldReturn !== null ? strategyReturn - buyHoldReturn : null,
    maxDrawdown: moves ? maxDd * 100 : null,
    buyHoldDrawdown: moves ? bhDd * 100 : null,
    timeInMarket: moves ? longMoves / moves : null,
    confidenceEce: sparse.length ? ece : null,
    confidenceBrier: sparse.length ? brier / sparse.length : null
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

/** Directional calls inside the window, stepped by the horizon, future close still inside it. */
export function windowSparseCalls(points: EvalPoint[], input: { from: number; to: number; horizon: number }): SparseCall[] {
  const inside: number[] = []
  for (let i = 0; i < points.length; i++) {
    const point = points[i]
    if (!point || !(point.close > 0) || point.t < input.from) continue
    if (point.t >= input.to) break
    inside.push(i)
  }
  return sparseCalls(points, inside, Math.max(1, Math.floor(input.horizon)), input.to)
}

/** Directional calls inside the window, stepped by the horizon, whose future close is still inside it. */
export function sparseCalls(points: EvalPoint[], inside: number[], horizon: number, to: number): SparseCall[] {
  const out: SparseCall[] = []
  let nextAllowed = -1
  for (const index of inside) {
    if (index < nextAllowed) continue
    const point = points[index]
    if (!point || (point.signal !== 'BUY' && point.signal !== 'SELL')) continue
    const later = points[index + horizon]
    if (!later || later.t >= to || !(later.close > 0) || !(point.close > 0)) continue
    const hit = point.signal === 'BUY' ? later.close > point.close : later.close < point.close
    out.push({
      index,
      signal: point.signal,
      score: point.score,
      confidence: point.confidence,
      trend: point.trend,
      hit
    })
    nextAllowed = index + horizon
  }
  return out
}
