export type DailyPrice = { date: string; usd: number }
export type TimedPrice = { t: number; usd: number }

export function priceOk(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value < 10_000_000
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

/** Last published print on each UTC date. Days with no print are omitted. */
export function bucketDaily(points: TimedPrice[]): DailyPrice[] {
  const byDate = new Map<string, TimedPrice>()
  for (const point of points) {
    if (!Number.isFinite(point.t) || !priceOk(point.usd)) continue
    const date = new Date(point.t).toISOString().slice(0, 10)
    const prev = byDate.get(date)
    if (!prev || point.t >= prev.t) byDate.set(date, point)
  }
  return [...byDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([date, point]) => ({ date, usd: point.usd }))
}

export function pricesFromCoinGecko(data: unknown): DailyPrice[] | null {
  const prices = asRecord(data)?.prices
  if (!Array.isArray(prices)) return null
  const points: TimedPrice[] = []
  for (const row of prices) {
    if (!Array.isArray(row)) continue
    const time = asNumber(row[0])
    const usd = asNumber(row[1])
    if (time === null || usd === null) continue
    points.push({ t: time, usd })
  }
  const daily = bucketDaily(points)
  return daily.length ? daily : null
}

export function pricesFromKraken(data: unknown): DailyPrice[] | null {
  const root = asRecord(data)
  const errors = root?.error
  if (Array.isArray(errors) && errors.length) return null
  const result = asRecord(root?.result)
  if (!result) return null
  const candles = Object.entries(result).find(([key, value]) => key !== 'last' && Array.isArray(value))?.[1]
  if (!Array.isArray(candles)) return null
  const points: TimedPrice[] = []
  for (const candle of candles) {
    if (!Array.isArray(candle)) continue
    const time = asNumber(candle[0])
    const close = asNumber(candle[4])
    if (time === null || close === null) continue
    points.push({ t: time * 1000, usd: close })
  }
  const daily = bucketDaily(points)
  return daily.length ? daily : null
}

export function pricesFromBitfinex(data: unknown): DailyPrice[] | null {
  if (!Array.isArray(data) || !data.length) return null
  if (typeof data[0] === 'string') return null
  const points: TimedPrice[] = []
  for (const candle of data) {
    if (!Array.isArray(candle)) continue
    const time = asNumber(candle[0])
    const close = asNumber(candle[2])
    if (time === null || close === null) continue
    points.push({ t: time, usd: close })
  }
  const daily = bucketDaily(points)
  return daily.length ? daily : null
}

export function pricesFromCoinbase(data: unknown): DailyPrice[] | null {
  if (!Array.isArray(data)) return null
  const points: TimedPrice[] = []
  for (const candle of data) {
    if (!Array.isArray(candle)) continue
    const time = asNumber(candle[0])
    const close = asNumber(candle[4])
    if (time === null || close === null) continue
    points.push({ t: time * 1000, usd: close })
  }
  return bucketDaily(points)
}
