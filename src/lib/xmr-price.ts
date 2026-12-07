// Server-side XMR/USD quote. The browser never calls these hosts; /api/xmr-price
// does, and caches the answer so a visitor poll does not become an upstream poll.
// No cookies, no visitor headers, no logging.

const COINGECKO_PRICE = 'https://api.coingecko.com/api/v3/simple/price?ids=monero&vs_currencies=usd&include_24hr_change=true'
const COINGECKO_CHART = 'https://api.coingecko.com/api/v3/coins/monero/market_chart?vs_currency=usd&days=1'
const KRAKEN_OHLC = 'https://api.kraken.com/0/public/OHLC?pair=XMRUSD&interval=60'
const COINCAP_ASSET = 'https://api.coincap.io/v2/assets/monero'
const COINCAP_HISTORY = 'https://api.coincap.io/v2/assets/monero/history?interval=h1'

const SPARKLINE_POINTS = 32
const TTL_MS = 60_000

export type XmrQuote = {
  usd: number
  change24h: number
  sparkline: number[]
}

let cached: { at: number; quote: XmrQuote } | null = null

function priceOk(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value < 1_000_000
}

function changeOk(value: number): boolean {
  return Number.isFinite(value) && value > -100 && value < 10_000
}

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

export function downsample(values: number[], points = SPARKLINE_POINTS): number[] {
  const clean = values.filter(priceOk)
  if (clean.length < 2) return []
  if (clean.length <= points) return clean
  const out: number[] = []
  const step = (clean.length - 1) / (points - 1)
  for (let i = 0; i < points; i++) out.push(clean[Math.round(i * step)])
  return out
}

function changeFrom(series: number[]): number | null {
  if (series.length < 2) return null
  const first = series[0]
  const last = series[series.length - 1]
  if (!priceOk(first) || !priceOk(last)) return null
  const change = ((last - first) / first) * 100
  return changeOk(change) ? change : null
}

export function quoteFromCoinGeckoPrice(data: unknown): { usd: number; change24h: number } | null {
  const monero = asRecord(asRecord(data)?.monero)
  if (!monero) return null
  const usd = asNumber(monero.usd)
  const change24h = asNumber(monero.usd_24h_change)
  if (usd === null || !priceOk(usd) || change24h === null || !changeOk(change24h)) return null
  return { usd, change24h }
}

export function quoteFromCoinGeckoChart(data: unknown): { usd: number; change24h: number; sparkline: number[] } | null {
  const prices = asRecord(data)?.prices
  if (!Array.isArray(prices)) return null
  const series = prices
    .map(point => (Array.isArray(point) ? asNumber(point[1]) : null))
    .filter((value): value is number => value !== null && priceOk(value))
  const sparkline = downsample(series)
  const usd = series[series.length - 1]
  const change24h = changeFrom(series)
  if (usd === undefined || !priceOk(usd) || change24h === null) return null
  return { usd, change24h, sparkline }
}

export function quoteFromKrakenOhlc(data: unknown): XmrQuote | null {
  const result = asRecord(asRecord(data)?.result)
  if (!result) return null
  const candles = Object.entries(result).find(([key, value]) => key !== 'last' && Array.isArray(value))?.[1]
  if (!Array.isArray(candles)) return null
  const closes = candles
    .map(candle => (Array.isArray(candle) ? asNumber(candle[4]) : null))
    .filter((value): value is number => value !== null && priceOk(value))
  const recent = closes.slice(-24)
  const sparkline = downsample(recent)
  const usd = recent[recent.length - 1]
  const change24h = changeFrom(recent)
  if (usd === undefined || !priceOk(usd) || change24h === null) return null
  return { usd, change24h, sparkline }
}

export function quoteFromCoinCap(asset: unknown, history: unknown): XmrQuote | null {
  const row = asRecord(asRecord(asset)?.data)
  const usd = asNumber(row?.priceUsd)
  const change24h = asNumber(row?.changePercent24Hr)
  if (usd === null || !priceOk(usd) || change24h === null || !changeOk(change24h)) return null
  const points = asRecord(history)?.data
  const series = Array.isArray(points)
    ? points.map(point => asNumber(asRecord(point)?.priceUsd)).filter((value): value is number => value !== null && priceOk(value))
    : []
  return { usd, change24h, sparkline: downsample(series.slice(-24)) }
}

async function readJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/xmr-price' },
      cache: 'no-store',
      redirect: 'manual',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(6000)
    })
    if (!res.ok || (res.status >= 300 && res.status < 400)) return null
    return await res.json()
  } catch {
    return null
  }
}

async function fromCoinGecko(): Promise<XmrQuote | null> {
  const [priceBody, chartBody] = await Promise.all([readJson(COINGECKO_PRICE), readJson(COINGECKO_CHART)])
  const price = quoteFromCoinGeckoPrice(priceBody)
  const chart = quoteFromCoinGeckoChart(chartBody)
  if (price) return { usd: price.usd, change24h: price.change24h, sparkline: chart?.sparkline ?? [] }
  return chart
}

async function fromCoinCap(): Promise<XmrQuote | null> {
  const [asset, history] = await Promise.all([readJson(COINCAP_ASSET), readJson(COINCAP_HISTORY)])
  return quoteFromCoinCap(asset, history)
}

async function fetchUpstream(): Promise<XmrQuote | null> {
  const gecko = await fromCoinGecko()
  if (gecko) return gecko
  const kraken = quoteFromKrakenOhlc(await readJson(KRAKEN_OHLC))
  if (kraken) return kraken
  return fromCoinCap()
}

export async function getXmrQuote(): Promise<XmrQuote | null> {
  const now = Date.now()
  if (cached && now - cached.at < TTL_MS) return cached.quote
  const quote = await fetchUpstream()
  if (quote) {
    cached = { at: now, quote }
    return quote
  }
  return cached?.quote ?? null
}
