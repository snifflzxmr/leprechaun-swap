import type { Currency } from '@/lib/signals/profiles'
import type { Candle, SignalMarket } from '@/lib/signals/types'

export type SpotTicker = {
  price: number | null
  change24h: number | null
  change7d: number | null
  marketCap: number | null
  volume24h: number | null
  high24h: number | null
  low24h: number | null
}

const DAY_MS = 86_400_000

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

export function priceOk(value: number, currency: Currency): boolean {
  if (!Number.isFinite(value) || value <= 0) return false
  if (currency === 'btc') return value < 10
  return value < 1_000_000
}

function changeOk(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value <= -99 || value >= 2000) return null
  return value
}

export function cleanCandles(rows: Candle[], currency: Currency): Candle[] {
  const byTime = new Map<number, Candle>()
  for (const row of rows) {
    if (!Number.isFinite(row.t) || !priceOk(row.c, currency)) continue
    const open = priceOk(row.o, currency) ? row.o : row.c
    const high = Math.max(row.h, row.c, open)
    const low = Math.min(row.l, row.c, open)
    if (!(low > 0)) continue
    byTime.set(row.t, {
      t: row.t,
      o: open,
      h: high,
      l: low,
      c: row.c,
      v: row.v !== null && Number.isFinite(row.v) && row.v > 0 ? row.v : null
    })
  }
  return [...byTime.values()].sort((a, b) => a.t - b.t)
}

export function candlesFromCoinGecko(data: unknown, currency: Currency): Candle[] | null {
  const row = asRecord(data)
  if (!row || !Array.isArray(row.prices)) return null
  const volumes = Array.isArray(row.total_volumes) ? row.total_volumes : []
  const candles: Candle[] = []
  row.prices.forEach((point, index) => {
    if (!Array.isArray(point)) return
    const time = asNumber(point[0])
    const close = asNumber(point[1])
    if (time === null || close === null) return
    const volumePoint = volumes[index]
    const volume = Array.isArray(volumePoint) ? asNumber(volumePoint[1]) : null
    candles.push({ t: time, o: close, h: close, l: close, c: close, v: volume })
  })
  const cleaned = cleanCandles(candles, currency)
  return cleaned.length ? cleaned : null
}

export function tickerFromCoinGecko(data: unknown): SpotTicker | null {
  if (!Array.isArray(data) || !data.length) return null
  const row = asRecord(data[0])
  if (!row) return null
  const change7 = asNumber(row.price_change_percentage_7d_in_currency) ?? asNumber(row.price_change_percentage_7d)
  return {
    price: asNumber(row.current_price),
    change24h: changeOk(asNumber(row.price_change_percentage_24h)),
    change7d: changeOk(change7),
    marketCap: asNumber(row.market_cap),
    volume24h: asNumber(row.total_volume),
    high24h: asNumber(row.high_24h),
    low24h: asNumber(row.low_24h)
  }
}

export function candlesFromKraken(data: unknown, currency: Currency): Candle[] | null {
  const result = asRecord(asRecord(data)?.result)
  if (!result) return null
  const errors = asRecord(data)?.error
  if (Array.isArray(errors) && errors.length) return null
  const candles = Object.entries(result).find(([key, value]) => key !== 'last' && Array.isArray(value))?.[1]
  if (!Array.isArray(candles)) return null
  const rows: Candle[] = []
  for (const candle of candles) {
    if (!Array.isArray(candle)) continue
    const time = asNumber(candle[0])
    const open = asNumber(candle[1])
    const high = asNumber(candle[2])
    const low = asNumber(candle[3])
    const close = asNumber(candle[4])
    const volume = asNumber(candle[6])
    if (time === null || close === null || open === null || high === null || low === null) continue
    rows.push({ t: time * 1000, o: open, h: high, l: low, c: close, v: volume })
  }
  const cleaned = cleanCandles(rows, currency)
  return cleaned.length ? cleaned : null
}

export function overlayOhlc(base: Candle[], ohlc: Candle[]): { candles: Candle[]; matched: number } {
  const byDay = new Map<number, Candle>()
  for (const candle of ohlc) byDay.set(Math.floor(candle.t / DAY_MS), candle)
  let matched = 0
  const candles = base.map(candle => {
    const extra = byDay.get(Math.floor(candle.t / DAY_MS))
    if (!extra) return candle
    matched += 1
    return {
      ...candle,
      o: extra.o,
      h: Math.max(extra.h, candle.c),
      l: Math.min(extra.l, candle.c)
    }
  })
  return { candles, matched }
}

function applySpot(candles: Candle[], spot: number | null, now: number, currency: Currency): Candle[] {
  if (!candles.length || spot === null || !priceOk(spot, currency)) return candles
  const last = candles[candles.length - 1]
  if (!last || Math.abs(spot / last.c - 1) > 0.45) return candles
  const sameDay = Math.floor(last.t / DAY_MS) === Math.floor(now / DAY_MS)
  if (sameDay) {
    const next = candles.slice()
    next[next.length - 1] = { ...last, c: spot, h: Math.max(last.h, spot), l: Math.min(last.l, spot) }
    return next
  }
  return [...candles, { t: now, o: last.c, h: Math.max(last.c, spot), l: Math.min(last.c, spot), c: spot, v: null }]
}

function changeOver(candles: Candle[], bars: number): number | null {
  if (candles.length < bars + 1) return null
  const end = candles[candles.length - 1]?.c
  const start = candles[candles.length - 1 - bars]?.c
  if (!end || !start) return null
  return changeOk((end / start - 1) * 100)
}

function range24(hourly: Candle[] | null, daily: Candle[]): { high: number; low: number } | null {
  if (hourly && hourly.length >= 2) {
    const end = hourly[hourly.length - 1]?.t ?? 0
    const window = hourly.filter(candle => candle.t >= end - DAY_MS)
    if (window.length >= 2) {
      return { high: Math.max(...window.map(candle => candle.h)), low: Math.min(...window.map(candle => candle.l)) }
    }
  }
  const last = daily[daily.length - 1]
  if (last && last.h > last.l) return { high: last.h, low: last.l }
  return null
}

export function assembleMarket(input: {
  currency: Currency
  now: number
  geckoDaily: Candle[] | null
  geckoHourly: Candle[] | null
  ticker: SpotTicker | null
  krakenDaily: Candle[] | null
  krakenHourly: Candle[] | null
}): SignalMarket | null {
  const gecko = input.geckoDaily && input.geckoDaily.length >= 30 ? input.geckoDaily : null
  const kraken = input.krakenDaily && input.krakenDaily.length >= 30 ? input.krakenDaily : null
  if (!gecko && !kraken) return null

  let daily = (gecko ?? kraken)!
  let source = gecko ? 'CoinGecko' : 'Kraken'
  const notes: string[] = []
  let ohlc = false

  if (gecko && kraken) {
    const overlaid = overlayOhlc(gecko, kraken)
    if (overlaid.matched >= gecko.length * 0.5) {
      daily = overlaid.candles
      ohlc = true
      source = 'CoinGecko, Kraken high/low'
      notes.push('High and low come from Kraken. The close is the CoinGecko price.')
    }
  } else if (!gecko && kraken) {
    ohlc = kraken.some(candle => candle.h > candle.l)
    notes.push('CoinGecko did not return a daily history, so this reading uses Kraken candles.')
  } else {
    notes.push('High and low were not in the daily feed, so the volatility band is a close-to-close proxy.')
  }

  const historyAge = input.now - daily[daily.length - 1].t
  if (historyAge > 120 * 60 * 60 * 1000) return null
  const stale = historyAge > 36 * 60 * 60 * 1000
  if (stale) notes.push('The newest daily candle is older than 36 hours.')

  const spot = input.ticker?.price ?? null
  daily = applySpot(daily.slice(-400), spot, input.now, input.currency)
  const price = daily[daily.length - 1]?.c
  if (!price || !priceOk(price, input.currency)) return null

  const hourlySource = input.krakenHourly && input.krakenHourly.length >= 24 ? input.krakenHourly : input.geckoHourly
  const hourly = (hourlySource ?? []).slice(-200)
  if (input.krakenHourly && hourlySource === input.krakenHourly) notes.push('The 7-day chart can use Kraken hourly candles.')
  else if (hourly.length) notes.push('Hourly candles are closes from CoinGecko.')

  const span = range24(hourly, daily)
  const high24h = input.ticker?.high24h && priceOk(input.ticker.high24h, input.currency) ? input.ticker.high24h : (span?.high ?? null)
  const low24h = input.ticker?.low24h && priceOk(input.ticker.low24h, input.currency) ? input.ticker.low24h : (span?.low ?? null)

  return {
    ok: true,
    currency: input.currency,
    source,
    note: notes.join(' '),
    fetchedAt: input.now,
    stale,
    price,
    change24h: input.ticker?.change24h ?? changeOver(hourly.length >= 25 ? hourly : daily, hourly.length >= 25 ? 24 : 1),
    change7d: input.ticker?.change7d ?? changeOver(daily, 7),
    marketCap: input.ticker?.marketCap && input.ticker.marketCap > 0 ? input.ticker.marketCap : null,
    volume24h: input.ticker?.volume24h && input.ticker.volume24h > 0 ? input.ticker.volume24h : null,
    high24h,
    low24h,
    ohlc,
    daily,
    hourly
  }
}
