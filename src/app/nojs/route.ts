import { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { listNojsAssets } from '@/lib/nojs/assets'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderForm } from '@/lib/nojs/pages'
import { getObservatoryGrade } from '@/lib/security-scans'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  await getObservatoryGrade()
  const retryAfter = rateLimit(req, 'nojs-form', 120)
  if (retryAfter !== null) {
    return htmlResponse(renderForm({ theme: 'forest', assets: [], error: 'Too many requests. Wait a moment and try again.' }), 429, {
      'Retry-After': String(retryAfter)
    })
  }
  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  const assets = await listNojsAssets()
  return htmlResponse(renderForm({ theme, assets }))
}
