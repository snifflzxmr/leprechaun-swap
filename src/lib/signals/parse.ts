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

function paprikaQuote(data: unknown, currency: Currency): Record<string, unknown> | null {
  const quotes = asRecord(asRecord(data)?.quotes)
  if (!quotes) return null
  return asRecord(quotes[currency.toUpperCase()])
}

/** CoinPaprika daily history is USD. Other quotes are converted after assembly. */
export function candlesFromPaprika(data: unknown, currency: Currency): Candle[] | null {
  if (!Array.isArray(data) || currency !== 'usd') return null
  const candles: Candle[] = []
  for (const point of data) {
    const row = asRecord(point)
    if (!row) continue
    const stamp = typeof row.timestamp === 'string' ? Date.parse(row.timestamp) : asNumber(row.timestamp)
    const close = asNumber(row.price)
    if (stamp === null || !Number.isFinite(stamp) || close === null) continue
    const volume = asNumber(row.volume_24h)
    candles.push({ t: stamp, o: close, h: close, l: close, c: close, v: volume })
  }
  const cleaned = cleanCandles(candles, currency)
  return cleaned.length ? cleaned : null
}

export function tickerFromPaprika(data: unknown, currency: Currency): SpotTicker | null {
  const row = paprikaQuote(data, currency)
  if (!row) return null
  return {
    price: asNumber(row.price),
    change24h: changeOk(asNumber(row.percent_change_24h)),
    change7d: changeOk(asNumber(row.percent_change_7d)),
    marketCap: asNumber(row.market_cap),
    volume24h: asNumber(row.volume_24h),
    high24h: null,
    low24h: null
  }
}

/** Target-currency units per 1 USD, from the same CoinPaprika ticker. */
export function paprikaFxRate(data: unknown, currency: Currency): number | null {
  if (currency === 'usd') return 1
  const usd = asNumber(paprikaQuote(data, 'usd')?.price)
  const quote = asNumber(paprikaQuote(data, currency)?.price)
  if (usd === null || quote === null || !(usd > 0) || !(quote > 0)) return null
  const rate = quote / usd
  return Number.isFinite(rate) && rate > 0 ? rate : null
}

function scaleCandle(candle: Candle, rate: number): Candle {
  return {
    t: candle.t,
    o: candle.o * rate,
    h: candle.h * rate,
    l: candle.l * rate,
    c: candle.c * rate,
    v: candle.v
  }
}

/** Reprice a USD reading into EUR, GBP, or BTC. Volume stays in coin units. */
export function convertUsdMarket(market: SignalMarket, currency: Currency, rate: number): SignalMarket | null {
  if (currency === 'usd' || !Number.isFinite(rate) || !(rate > 0)) return null
  const daily = cleanCandles(market.daily.map(candle => scaleCandle(candle, rate)), currency)
  const hourly = cleanCandles(market.hourly.map(candle => scaleCandle(candle, rate)), currency)
  const price = market.price * rate
  if (!priceOk(price, currency) || daily.length < 30) return null
  const scale = (value: number | null) => (value !== null && Number.isFinite(value) ? value * rate : null)
  return {
    ...market,
    currency,
    price,
    marketCap: scale(market.marketCap),
    high24h: scale(market.high24h),
    low24h: scale(market.low24h),
    daily,
    hourly,
    note: `${market.note} Converted from USD.`.trim()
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

/** A quoted 0% is kept only when the candles also show no move. Some fallbacks report 0 when the change is missing. */
function quoteChange(quoted: number | null, derived: number | null): number | null {
  if (quoted !== null && quoted !== 0) return quoted
  if (derived !== null) return derived
  return quoted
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
  fallbackDaily?: Candle[] | null
  fallbackHourly?: Candle[] | null
  fallbackSource?: string
}): SignalMarket | null {
  const gecko = input.geckoDaily && input.geckoDaily.length >= 30 ? input.geckoDaily : null
  const kraken = input.krakenDaily && input.krakenDaily.length >= 30 ? input.krakenDaily : null
  const fallback = input.fallbackDaily && input.fallbackDaily.length >= 30 ? input.fallbackDaily : null
  if (!gecko && !kraken && !fallback) return null

  let daily = (gecko ?? kraken ?? fallback)!
  let source = gecko ? 'CoinGecko' : kraken ? 'Kraken' : (input.fallbackSource ?? 'CoinPaprika')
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
  } else if (!gecko && !kraken && fallback) {
    notes.push('CoinGecko did not return a daily history, so this reading uses CoinPaprika closes.')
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

  const hourlySource =
    input.krakenHourly && input.krakenHourly.length >= 24
      ? input.krakenHourly
      : input.geckoHourly && input.geckoHourly.length
        ? input.geckoHourly
        : input.fallbackHourly
  const hourly = (hourlySource ?? []).slice(-200)
  if (input.krakenHourly && hourlySource === input.krakenHourly) notes.push('The 7-day range uses Kraken hourly candles.')
  else if (hourly.length && hourlySource === input.geckoHourly) notes.push('Hourly candles are closes from CoinGecko.')
  else if (hourly.length) notes.push('Hourly candles are closes from CoinPaprika.')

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
    change24h: quoteChange(input.ticker?.change24h ?? null, changeOver(hourly.length >= 25 ? hourly : daily, hourly.length >= 25 ? 24 : 1)),
    change7d: quoteChange(input.ticker?.change7d ?? null, changeOver(daily, 7)),
    marketCap: input.ticker?.marketCap && input.ticker.marketCap > 0 ? input.ticker.marketCap : null,
    volume24h: input.ticker?.volume24h && input.ticker.volume24h > 0 ? input.ticker.volume24h : null,
    high24h,
    low24h,
    ohlc,
    daily,
    hourly
  }
}
