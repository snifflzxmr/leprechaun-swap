import { NextRequest } from 'next/server'
import { loadMoneroNodeStatus } from '@/lib/monero-node'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderNodeDocument } from '@/lib/nojs/node-view'
import { rateLimit } from '@/lib/rate-limit'
import { getObservatoryGrade } from '@/lib/security-scans'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  await getObservatoryGrade()
  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  const retryAfter = rateLimit(req, 'nojs-node', 40)
  if (retryAfter !== null) {
    return htmlResponse(
      renderNodeDocument({ theme, status: null, notice: 'Too many requests. Wait a moment and reload.' }),
      429,
      { 'Retry-After': String(retryAfter) }
    )
  }
  const status = await loadMoneroNodeStatus()
  return htmlResponse(renderNodeDocument({ theme, status }))
}
