import { NextRequest, NextResponse } from 'next/server'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { CDN, NO_STORE_HEADERS, publicCdnHeaders } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { DISCLAIMER } from '@/lib/time-machine/format'
import { failureMessage, loadComparison } from '@/lib/time-machine/load'
import { rawFromSearch } from '@/lib/time-machine/query'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function json(body: unknown, headers: Record<string, string>, status = 200) {
  return NextResponse.json(body, { status, headers })
}

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'time-machine', 60)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }
  const raw = rawFromSearch(req.nextUrl.searchParams)
  if (!raw) {
    return apiError(400, 'missing_query', 'Missing comparison', 'Pass amount, from, to, and date.')
  }
  const loaded = await loadComparison(raw)
  if (!loaded.ok) {
    const status = loaded.failure.code === 'bad_amount' || loaded.failure.code === 'bad_date' || loaded.failure.code === 'unknown_asset' || loaded.failure.code === 'same_asset' || loaded.failure.code === 'not_past' ? 400 : 200
    return json({ ok: false, code: loaded.failure.code, error: failureMessage(loaded.failure), disclaimer: DISCLAIMER }, NO_STORE_HEADERS, status)
  }
  return json(
    {
      ok: true,
      amountUsd: loaded.result.amountUsd,
      from: loaded.from.ticker,
      to: loaded.to.ticker,
      date: loaded.result.date,
      endDate: loaded.result.endDate,
      sentence: loaded.sentence,
      holdUsd: loaded.result.holdUsd,
      swapUsd: loaded.result.swapUsd,
      differenceUsd: loaded.result.differenceUsd,
      differencePct: loaded.result.differencePct,
      fromQty: loaded.result.fromQty,
      toQty: loaded.result.toQty,
      fromPriceThen: loaded.result.fromPriceThen,
      toPriceThen: loaded.result.toPriceThen,
      fromPriceNow: loaded.result.fromPriceNow,
      toPriceNow: loaded.result.toPriceNow,
      points: loaded.result.points,
      sources: {
        from: loaded.fromSeries.label,
        to: loaded.toSeries.label
      },
      stale: loaded.fromSeries.stale || loaded.toSeries.stale,
      feesIgnored: true,
      swapHref: loaded.swapHref,
      disclaimer: DISCLAIMER
    },
    publicCdnHeaders(CDN.timeMachine)
  )
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
