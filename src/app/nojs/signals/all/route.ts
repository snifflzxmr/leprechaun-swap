import { NextRequest } from 'next/server'
import { getSignalBoard } from '@/lib/signals/board'
import { renderSignalsBoard } from '@/lib/nojs/signals-view'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'nojs-signals-all', 20)
  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  if (retryAfter !== null) {
    return htmlResponse(renderSignalsBoard({ theme, rows: [] }), 429, { 'Retry-After': String(retryAfter) })
  }
  const rows = await getSignalBoard()
  return htmlResponse(renderSignalsBoard({ theme, rows }))
}
