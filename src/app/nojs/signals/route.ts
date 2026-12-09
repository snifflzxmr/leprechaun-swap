import { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderSignalsDocument } from '@/lib/nojs/signals-view'
import { getSignalMarket } from '@/lib/signals/market'
import { getSignalNews } from '@/lib/signals/news'
import { parseCurrency, parseTimeframe } from '@/lib/signals/profiles'
import { computeSignal } from '@/lib/signals/score'
import { seriesFor } from '@/lib/signals/series'
import { applyThreat, buildThreat } from '@/lib/signals/threat'
import { getObservatoryGrade } from '@/lib/security-scans'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  await getObservatoryGrade()
  const retryAfter = rateLimit(req, 'nojs-signals', 40)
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
        news: { ok: false, stale: false, fetchedAt: null, items: [], error: 'Not loaded.' }
      }),
      429,
      { 'Retry-After': String(retryAfter) }
    )
  }

  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  const currency = parseCurrency(req.nextUrl.searchParams.get('currency')) ?? 'usd'
  const timeframe = parseTimeframe(req.nextUrl.searchParams.get('timeframe')) ?? 'swing'
  const [market, news] = await Promise.all([getSignalMarket(currency), getSignalNews()])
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
        news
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
    barHours: series.barHours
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
      news
    })
  )
}
