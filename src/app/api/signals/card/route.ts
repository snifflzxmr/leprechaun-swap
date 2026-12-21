import { NextRequest } from 'next/server'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { parseSignalAsset, signalAsset } from '@/lib/signals/asset'
import type { CardModel, CardTheme } from '@/lib/signals/card'
import { renderSignalCard } from '@/lib/signals/card-image'
import { currencyLabel, parseCurrency, parseRisk, parseTimeframe, RISK, TIMEFRAME } from '@/lib/signals/profiles'
import { cardStamp } from '@/lib/signals/share'
import type { SignalSide } from '@/lib/signals/types'

export const runtime = 'nodejs'

function bad(message: string) {
  return new Response(message, { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8', ...NO_STORE_HEADERS } })
}

function asSide(value: unknown): SignalSide | null {
  return value === 'BUY' || value === 'SELL' || value === 'HOLD' ? value : null
}

function asSpark(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length > 42) return null
  const spark = value.filter((item): item is number => typeof item === 'number' && Number.isFinite(item) && item > 0)
  return spark.length === value.length ? spark : null
}

export async function POST(req: NextRequest) {
  const retryAfter = rateLimit(req, 'signals-card-view', 40)
  if (retryAfter !== null) {
    return new Response('Too many requests', {
      status: 429,
      headers: { 'retry-after': String(retryAfter), ...NO_STORE_HEADERS, 'content-type': 'text/plain; charset=utf-8' }
    })
  }
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return bad('The card request was not usable.')
  const asset = parseSignalAsset(typeof body.asset === 'string' ? body.asset : 'xmr')
  const currency = parseCurrency(typeof body.currency === 'string' ? body.currency : null)
  const timeframe = parseTimeframe(typeof body.timeframe === 'string' ? body.timeframe : null)
  const risk = parseRisk(typeof body.risk === 'string' ? body.risk : null)
  const signal = asSide(body.signal)
  const score = typeof body.score === 'number' ? body.score : null
  const price = typeof body.price === 'number' ? body.price : null
  const confidence = typeof body.confidence === 'number' ? body.confidence : null
  const spark = asSpark(body.spark)
  const theme: CardTheme = body.theme === 'plasma' ? 'plasma' : 'forest'
  if (!asset || !currency || !signalAsset(asset).currencies.includes(currency) || !timeframe || !risk || !signal || score === null || price === null || confidence === null || !spark) {
    return bad('The card request was not usable.')
  }
  if (!Number.isFinite(score) || score < -100 || score > 100 || !Number.isFinite(price) || price <= 0 || !Number.isFinite(confidence)) {
    return bad('The card request was not usable.')
  }
  const changeLabel = typeof body.change24h === 'string' ? body.change24h.slice(0, 16) : '—'
  // The card fonts do not include the bitcoin sign, so BTC prices use the same label as the crawler card.
  const priceLabel = currency === 'btc' ? `BTC ${price.toFixed(8)}` : typeof body.priceLabel === 'string' ? body.priceLabel.slice(0, 32) : String(price)
  const regime = typeof body.regime === 'string' ? body.regime.slice(0, 40) : ''
  const changeUp = body.changeUp === true ? true : body.changeUp === false ? false : null
  const stale = body.stale === true
  const model: CardModel = {
    theme,
    signal,
    scoreLabel: String(Math.round(score)),
    priceLabel,
    changeLabel,
    changeUp,
    regime,
    confidenceLabel: `${Math.round(confidence)}% confidence`,
    setting: `${RISK[risk].label} · ${TIMEFRAME[timeframe].label} · ${currencyLabel(currency)}${stale ? ' · stale' : ''}`,
    stale,
    spark,
    stamp: cardStamp(signal, score, price)
  }
  const image = await renderSignalCard(model, { maxAge: 0, sMaxAge: 1, swr: 0 }, asset)
  image.headers.set('content-type', 'image/png')
  image.headers.set('Cross-Origin-Resource-Policy', 'cross-origin')
  image.headers.set('x-content-type-options', 'nosniff')
  for (const [key, value] of Object.entries(NO_STORE_HEADERS)) image.headers.set(key, value)
  return image
}
