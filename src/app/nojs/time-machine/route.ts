import { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderTimeMachineDocument } from '@/lib/nojs/time-machine-view'
import { shareOrigin } from '@/lib/time-machine/format'
import { loadComparison } from '@/lib/time-machine/load'
import { rawFromSearch } from '@/lib/time-machine/query'
import { getObservatoryGrade } from '@/lib/security-scans'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  await getObservatoryGrade()
  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  const origin = shareOrigin(req.headers.get('x-forwarded-host') ?? req.headers.get('host'), req.headers.get('x-forwarded-proto'))
  const retryAfter = rateLimit(req, 'nojs-time-machine', 40)
  if (retryAfter !== null) {
    return htmlResponse(
      renderTimeMachineDocument({
        theme,
        raw: null,
        loaded: null,
        origin,
        notice: 'Too many requests. Wait a moment and reload.'
      }),
      429,
      { 'Retry-After': String(retryAfter) }
    )
  }
  const raw = rawFromSearch(req.nextUrl.searchParams)
  const loaded = raw ? await loadComparison(raw) : null
  return htmlResponse(renderTimeMachineDocument({ theme, raw, loaded, origin }))
}
