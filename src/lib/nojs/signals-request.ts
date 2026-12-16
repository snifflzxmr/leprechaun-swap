import { NextRequest } from 'next/server'
import type { SignalAssetId } from '@/lib/signals/asset'
import { signalAsset } from '@/lib/signals/asset'
import { getSignalMarket } from '@/lib/signals/market'
import { getSignalNews } from '@/lib/signals/news'
import { parseCurrency, parseTimeframe, type Currency } from '@/lib/signals/profiles'
import { computeSignal } from '@/lib/signals/score'
import { seriesFor } from '@/lib/signals/series'
import { applyThreat, buildThreat } from '@/lib/signals/threat'
import { getObservatoryGrade } from '@/lib/security-scans'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderSignalsDocument } from '@/lib/nojs/signals-view'
import { rateLimit } from '@/lib/rate-limit'

function currencyFor(asset: SignalAssetId, raw: string | null): Currency {
  const parsed = parseCurrency(raw)
  if (parsed && signalAsset(asset).currencies.includes(parsed)) return parsed
  return 'usd'
}

export async function serveNojsSignals(req: NextRequest, asset: SignalAssetId): Promise<Response> {
  await getObservatoryGrade()
  const bucket = asset === 'xmr' ? 'nojs-signals' : `nojs-signals-${asset}`
  const retryAfter = rateLimit(req, bucket, 40)
  if (retryAfter !== null) {
    const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
    return htmlResponse(
      renderSignalsDocument({
        theme,
        currency: 'usd',
        timeframe: 'swing',
        market: null,
        marketError: 'Too many requests. Wait a moment and reload.',
        reading: null,
        threat: null,
        news: { ok: false, stale: false, fetchedAt: null, items: [], error: 'Not loaded.' },
        asset
      }),
      429,
      { 'Retry-After': String(retryAfter) }
    )
  }

  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  const currency = currencyFor(asset, req.nextUrl.searchParams.get('currency'))
  const timeframe = parseTimeframe(req.nextUrl.searchParams.get('timeframe')) ?? 'swing'
  const [market, news] = await Promise.all([getSignalMarket(currency, asset), getSignalNews(asset)])
  if (!market.ok) {
    return htmlResponse(
      renderSignalsDocument({
        theme,
        currency,
        timeframe,
        market: null,
        marketError: market.error,
        reading: null,
        threat: buildThreat({ reading: null, news: news.items, newsState: news.ok ? 'ready' : 'down', stale: false }),
        news,
        asset
      })
    )
  }

  const series = seriesFor(market, timeframe)
  const reading = computeSignal({
    candles: series.candles,
    risk: 'normal',
    timeframe,
    change24h: market.change24h,
    change7d: market.change7d,
    stale: market.stale,
    barHours: series.barHours,
    asset
  })
  const threat = buildThreat({
    reading,
    news: news.items,
    newsState: news.ok ? 'ready' : 'down',
    stale: market.stale
  })
  const shown = reading ? applyThreat(reading, threat) : null
  return htmlResponse(
    renderSignalsDocument({
      theme,
      currency,
      timeframe,
      market,
      marketError: null,
      reading: shown,
      threat,
      news,
      asset
    })
  )
}
