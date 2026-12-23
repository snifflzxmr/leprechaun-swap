import { NextRequest } from 'next/server'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderPayDocument } from '@/lib/nojs/pay-view'
import { rateLimit } from '@/lib/rate-limit'
import { getObservatoryGrade } from '@/lib/security-scans'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  await getObservatoryGrade()
  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  const retryAfter = rateLimit(req, 'nojs-pay', 40)
  if (retryAfter !== null) {
    return htmlResponse(renderPayDocument({ theme }), 429, { 'Retry-After': String(retryAfter) })
  }
  return htmlResponse(renderPayDocument({ theme }))
}
