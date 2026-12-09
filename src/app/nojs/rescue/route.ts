import { NextRequest } from 'next/server'
import { rateLimit } from '@/lib/rate-limit'
import { htmlResponse, parseTheme } from '@/lib/nojs/html'
import { renderRescueForm, renderRescueResult } from '@/lib/nojs/rescue-page'
import { viewForBody } from '@/lib/rescue/lookup'
import { getObservatoryGrade } from '@/lib/security-scans'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function flag(value: string | null): boolean {
  return value === '1' || value === 'on' || value === 'true'
}

export async function GET(req: NextRequest) {
  await getObservatoryGrade()
  const retryAfter = rateLimit(req, 'nojs-rescue', 60)
  const theme = parseTheme(req.nextUrl.searchParams.get('theme') ?? undefined)
  if (retryAfter !== null) {
    return htmlResponse(renderRescueForm({ theme, error: 'Too many requests. Wait a moment and try again.' }), 429, {
      'Retry-After': String(retryAfter)
    })
  }
  return htmlResponse(renderRescueForm({ theme }))
}

export async function POST(req: NextRequest) {
  await getObservatoryGrade()
  const form = await req.formData()
  const theme = parseTheme(typeof form.get('theme') === 'string' ? String(form.get('theme')) : undefined)
  const retryAfter = rateLimit(req, 'nojs-rescue', 40)
  if (retryAfter !== null) {
    return htmlResponse(renderRescueForm({ theme, error: 'Too many requests. Wait a moment and try again.' }), 429, {
      'Retry-After': String(retryAfter)
    })
  }
  const body = {
    hash: typeof form.get('hash') === 'string' ? String(form.get('hash')) : '',
    destination: typeof form.get('destination') === 'string' ? String(form.get('destination')) : '',
    memo: typeof form.get('memo') === 'string' ? String(form.get('memo')) : '',
    asset: typeof form.get('asset') === 'string' ? String(form.get('asset')) : '',
    amount: typeof form.get('amount') === 'string' ? String(form.get('amount')) : '',
    sentFromExchange: flag(typeof form.get('sentFromExchange') === 'string' ? String(form.get('sentFromExchange')) : null),
    evmReverted: flag(typeof form.get('evmReverted') === 'string' ? String(form.get('evmReverted')) : null),
    noMemo: flag(typeof form.get('noMemo') === 'string' ? String(form.get('noMemo')) : null)
  }
  try {
    const result = await viewForBody(body)
    if (result.view) return htmlResponse(renderRescueResult({ theme, view: result.view }), result.status)
    const error = result.error === 'empty' ? 'Paste a transaction hash, or the deposit address and what you sent.' : 'That does not look like a transaction hash.'
    return htmlResponse(renderRescueForm({ theme, error }), 400)
  } catch {
    return htmlResponse(renderRescueForm({ theme, error: 'The network did not answer. Try again in a moment.' }), 503)
  }
}
