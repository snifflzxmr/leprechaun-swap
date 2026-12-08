import { daysBetween, isIsoDate } from '@/lib/time-machine/dates'
import type { DailyPrice } from '@/lib/time-machine/parse'

export type PathPoint = {
  date: string
  holdUsd: number
  swapUsd: number
}

export type CompareResult = {
  amountUsd: number
  date: string
  endDate: string
  today: string
  fromQty: number
  toQty: number
  fromPriceThen: number
  toPriceThen: number
  fromPriceNow: number
  toPriceNow: number
  holdUsd: number
  swapUsd: number
  differenceUsd: number
  differencePct: number
  points: PathPoint[]
  feesIgnored: true
}

export type CompareFailure =
  | { code: 'bad_amount' }
  | { code: 'bad_date' }
  | { code: 'not_past'; today: string }
  | { code: 'missing_start'; side: 'from' | 'to'; date: string; firstDate: string | null; lastDate: string | null }
  | { code: 'no_later_price'; date: string }

export function indexPrices(rows: DailyPrice[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const row of rows) {
    if (!isIsoDate(row.date) || !Number.isFinite(row.usd) || row.usd <= 0) continue
    map.set(row.date, row.usd)
  }
  return map
}

function span(map: Map<string, number>): { firstDate: string | null; lastDate: string | null } {
  const dates = [...map.keys()].sort()
  return { firstDate: dates[0] ?? null, lastDate: dates[dates.length - 1] ?? null }
}

/**
 * Dollar value of a fee-free swap versus holding.
 * Quantity is amount / price on the start date. A later day is amount times
 * that day's price over the start price. Days missing from either series are
 * left out. Nothing is interpolated.
 */
export function compareSwap(input: {
  amountUsd: number
  date: string
  today: string
  from: DailyPrice[]
  to: DailyPrice[]
}): CompareResult | CompareFailure {
  if (!Number.isFinite(input.amountUsd) || input.amountUsd <= 0 || input.amountUsd > 1_000_000_000) return { code: 'bad_amount' }
  if (!isIsoDate(input.date) || !isIsoDate(input.today)) return { code: 'bad_date' }
  if (input.date >= input.today) return { code: 'not_past', today: input.today }

  const from = indexPrices(input.from.filter(row => row.date <= input.today))
  const to = indexPrices(input.to.filter(row => row.date <= input.today))
  const fromThen = from.get(input.date)
  const toThen = to.get(input.date)
  if (fromThen === undefined) return { code: 'missing_start', side: 'from', date: input.date, ...span(from) }
  if (toThen === undefined) return { code: 'missing_start', side: 'to', date: input.date, ...span(to) }

  const dates = [...from.keys()].filter(date => date >= input.date && date <= input.today && to.has(date)).sort()
  if (dates.length < 2 || dates[dates.length - 1] === input.date) return { code: 'no_later_price', date: input.date }

  const endDate = dates[dates.length - 1]
  const fromNow = from.get(endDate) as number
  const toNow = to.get(endDate) as number
  const fromQty = input.amountUsd / fromThen
  const toQty = input.amountUsd / toThen
  const points = dates.map(date => ({
    date,
    holdUsd: input.amountUsd * ((from.get(date) as number) / fromThen),
    swapUsd: input.amountUsd * ((to.get(date) as number) / toThen)
  }))
  const holdUsd = input.amountUsd * (fromNow / fromThen)
  const swapUsd = input.amountUsd * (toNow / toThen)
  return {
    amountUsd: input.amountUsd,
    date: input.date,
    endDate,
    today: input.today,
    fromQty,
    toQty,
    fromPriceThen: fromThen,
    toPriceThen: toThen,
    fromPriceNow: fromNow,
    toPriceNow: toNow,
    holdUsd,
    swapUsd,
    differenceUsd: swapUsd - holdUsd,
    differencePct: ((swapUsd - holdUsd) / holdUsd) * 100,
    points,
    feesIgnored: true
  }
}

export type ChartPoint = { x: number; y: number; gap: boolean }

export type ChartLayout = {
  width: number
  height: number
  holdPath: string
  swapPath: string
  holdPoints: ChartPoint[]
  swapPoints: ChartPoint[]
  min: number
  max: number
}

function pointsOf(points: PathPoint[], key: 'holdUsd' | 'swapUsd', xAt: (date: string) => number, yAt: (value: number) => number): ChartPoint[] {
  return points.map((point, index) => ({
    x: xAt(point.date),
    y: yAt(point[key]),
    gap: index > 0 && daysBetween(points[index - 1].date, point.date) > 1
  }))
}

function pathOf(points: PathPoint[], key: 'holdUsd' | 'swapUsd', xAt: (date: string) => number, yAt: (value: number) => number): string {
  let d = ''
  for (let i = 0; i < points.length; i++) {
    const point = points[i]
    const gap = i > 0 && daysBetween(points[i - 1].date, point.date) > 1
    d += `${i === 0 || gap ? 'M' : 'L'}${xAt(point.date).toFixed(1)} ${yAt(point[key]).toFixed(1)} `
  }
  return d.trim()
}

export function chartLayout(points: PathPoint[], width = 800, height = 320): ChartLayout | null {
  if (points.length < 2) return null
  const pad = 28
  const start = Date.parse(`${points[0].date}T00:00:00Z`)
  const end = Date.parse(`${points[points.length - 1].date}T00:00:00Z`)
  const spanT = Math.max(1, end - start)
  const values = points.flatMap(point => [point.holdUsd, point.swapUsd])
  const low = Math.min(...values)
  const high = Math.max(...values)
  const padY = (high - low) * 0.08 || Math.abs(high) * 0.02 || 1
  const min = low - padY
  const max = high + padY
  const spanV = max - min || 1
  const xAt = (date: string) => pad + ((Date.parse(`${date}T00:00:00Z`) - start) / spanT) * (width - pad * 2)
  const yAt = (value: number) => height - pad - ((value - min) / spanV) * (height - pad * 2)
  const holdPoints = pointsOf(points, 'holdUsd', xAt, yAt)
  const swapPoints = pointsOf(points, 'swapUsd', xAt, yAt)
  return {
    width,
    height,
    min,
    max,
    holdPath: pathOf(points, 'holdUsd', xAt, yAt),
    swapPath: pathOf(points, 'swapUsd', xAt, yAt),
    holdPoints,
    swapPoints
  }
}

/** Real points only, first and last kept. Used to thin a share-card thumbnail. */
export function samplePoints<T>(points: T[], max: number): T[] {
  if (max < 2 || points.length <= max) return points.slice()
  const out: T[] = []
  const step = (points.length - 1) / (max - 1)
  let lastIndex = -1
  for (let i = 0; i < max; i++) {
    const index = Math.round(i * step)
    if (index === lastIndex) continue
    out.push(points[index])
    lastIndex = index
  }
  return out
}
