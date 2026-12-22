export function json(data: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(data, {
    status,
    headers: { 'cache-control': 'private, no-store', ...headers }
  })
}

export function assertBrowserWrite(request: Request): Response | null {
  const site = request.headers.get('sec-fetch-site')
  if (site === 'same-origin' || site === 'none') return null
  if (site) return json({ error: 'cross-site request refused' }, 403)
  const origin = request.headers.get('origin')
  if (!origin || origin === 'null') return json({ error: 'cross-site request refused' }, 403)
  return null
}

const hits = new Map<string, { n: number; resetAt: number }>()

export function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  const entry = hits.get(key)
  if (!entry || now > entry.resetAt) {
    hits.set(key, { n: 1, resetAt: now + windowMs })
    return false
  }
  entry.n += 1
  return entry.n > max
}

export function clientKey(request: Request): string {
  return request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'local'
}

export function looksLikeSeed(value: string): boolean {
  const words = value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 25 || words.length === 24 || words.length === 12) {
    return words.every(word => /^[a-z]+$/.test(word))
  }
  return /spend.?key|private.?key|mnemonic|seed phrase/i.test(value)
}
