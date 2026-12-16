import { NextRequest } from 'next/server'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderPoolsPage } from '@/lib/nojs/pools-view'
import { loadPoolBoard } from '@/lib/pools/load'
import { parsePoolSort, parseSortDir } from '@/lib/pools/stats'
import { rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'nojs-pools', 20)
  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  const sort = parsePoolSort(req.nextUrl.searchParams.get('sort') ?? undefined)
  const dir = parseSortDir(req.nextUrl.searchParams.get('dir') ?? undefined, sort)
  if (retryAfter !== null) {
    return htmlResponse(renderPoolsPage({ theme, board: emptyBoard(), sort, dir }), 429, { 'Retry-After': String(retryAfter) })
  }
  const board = await loadPoolBoard()
  return htmlResponse(renderPoolsPage({ theme, board, sort, dir }))
}

function emptyBoard() {
  return {
    rows: [],
    runePriceUsd: null,
    chains: [],
    pausesKnown: false,
    midgard: false,
    thornode: false,
    fetchedAt: null,
    error: 'Too many requests. Retry shortly.',
    note: 'Pool data was not loaded.'
  }
}
