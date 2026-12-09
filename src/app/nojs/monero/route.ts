import { NextRequest } from 'next/server'
import { assessMoneroLaunch, launchCardPath, launchIntentUrl, launchShareText, launchShareUrl, loadMoneroLaunch, moneroOrigin } from '@/lib/monero-launch'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderMoneroDocument } from '@/lib/nojs/monero-view'
import { rateLimit } from '@/lib/rate-limit'
import { getObservatoryGrade } from '@/lib/security-scans'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  await getObservatoryGrade()
  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  const origin = moneroOrigin(req.headers.get('x-forwarded-host') ?? req.headers.get('host'), req.headers.get('x-forwarded-proto'))
  const retryAfter = rateLimit(req, 'nojs-monero', 40)
  if (retryAfter !== null) {
    const report = assessMoneroLaunch({ mimir: null, inbound: null, pools: null, now: Date.now(), env: {} })
    const shareUrl = launchShareUrl(origin, report.stamp)
    return htmlResponse(
      renderMoneroDocument({
        theme,
        report,
        shareUrl,
        intentUrl: launchIntentUrl(launchShareText(report, shareUrl)),
        cardUrl: launchCardPath(origin, report.stamp, theme),
        notice: 'Too many requests. Wait a moment and reload.'
      }),
      429,
      { 'Retry-After': String(retryAfter) }
    )
  }
  const report = await loadMoneroLaunch()
  const shareUrl = launchShareUrl(origin, report.stamp)
  return htmlResponse(
    renderMoneroDocument({
      theme,
      report,
      shareUrl,
      intentUrl: launchIntentUrl(launchShareText(report, shareUrl)),
      cardUrl: launchCardPath(origin, report.stamp, theme)
    })
  )
}
