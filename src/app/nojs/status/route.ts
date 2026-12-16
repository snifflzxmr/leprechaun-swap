import { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderStatus } from '@/lib/nojs/pages'
import { statusRefreshes } from '@/lib/nojs/progress'
import { lookupNojsStatus } from '@/lib/nojs/status'
import { getObservatoryGrade } from '@/lib/security-scans'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  await getObservatoryGrade()
  const retryAfter = rateLimit(req, 'nojs-status', 180)
  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  const hash = req.nextUrl.searchParams.get('hash') ?? ''
  const secret = req.nextUrl.searchParams.get('secret') ?? ''
  if (retryAfter !== null) {
    return htmlResponse(renderStatus({ theme, hash, refresh: false, lookup: { kind: 'unavailable' } }), 429, {
      'Retry-After': String(retryAfter)
    })
  }
  if (!hash.trim()) return htmlResponse(renderStatus({ theme, refresh: false }))
  if (hash.length > 300) return htmlResponse(renderStatus({ theme, lookup: { kind: 'invalid' }, refresh: false }), 400)

  const result = await lookupNojsStatus(hash, secret || undefined)
  const status = result.lookup.kind === 'found' ? result.lookup.swap.status : 'lookup'
  const refresh = result.lookup.kind === 'invalid' ? false : statusRefreshes(status)
  return htmlResponse(
    renderStatus({
      theme,
      hash: result.hash ?? hash,
      secret,
      lookup: result.lookup,
      stages: result.stages,
      refresh
    })
  )
}
