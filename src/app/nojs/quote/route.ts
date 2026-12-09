import { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { listNojsAssets } from '@/lib/nojs/assets'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderQuote } from '@/lib/nojs/pages'
import { inboundQrSvg } from '@/lib/nojs/qr'
import { quoteNojsSwap } from '@/lib/nojs/quote'
import { getObservatoryGrade } from '@/lib/security-scans'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function fieldsOf(req: NextRequest): Promise<URLSearchParams> {
  if (req.method === 'GET') return req.nextUrl.searchParams
  const form = await req.formData()
  const params = new URLSearchParams()
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string') params.set(key, value)
  }
  return params
}

function tooLong(params: URLSearchParams): boolean {
  const limits: Record<string, number> = { from: 120, to: 120, amount: 40, destination: 300, refund: 300, theme: 16 }
  for (const [key, max] of Object.entries(limits)) {
    if ((params.get(key) ?? '').length > max) return true
  }
  return false
}

async function handle(req: NextRequest) {
  await getObservatoryGrade()
  const retryAfter = rateLimit(req, 'nojs-quote', 40)
  if (retryAfter !== null) {
    const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
    return htmlResponse(renderQuote({ theme, error: 'Too many quotes. Wait a moment and try again.' }), 429, {
      'Retry-After': String(retryAfter)
    })
  }
  const params = await fieldsOf(req)
  const theme = parseTheme(params.get('theme') ?? undefined)
  if (tooLong(params)) return htmlResponse(renderQuote({ theme, error: 'One of those fields is too long.' }), 400)

  const assets = await listNojsAssets()
  const result = await quoteNojsSwap({
    assets,
    fromId: params.get('from') ?? '',
    toId: params.get('to') ?? '',
    amount: params.get('amount') ?? '',
    destination: params.get('destination') ?? '',
    refund: params.get('refund') ?? ''
  })
  if (!result.ok) return htmlResponse(renderQuote({ theme, error: result.error }), 400)

  const expired = result.quote.expiresAt != null && result.quote.expiresAt * 1000 <= Date.now()
  const qr = expired ? undefined : await inboundQrSvg(result.quote.inboundAddress)
  return htmlResponse(renderQuote({ theme, quote: result.quote, qr }))
}

export async function GET(req: NextRequest) {
  return handle(req)
}

export async function POST(req: NextRequest) {
  return handle(req)
}
