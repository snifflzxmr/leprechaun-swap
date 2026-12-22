export class BazaarError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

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
  const host = request.headers.get('host')
  if (!origin || origin === 'null' || !host) return json({ error: 'cross-site request refused' }, 403)
  try {
    if (new URL(origin).host !== host) return json({ error: 'cross-site request refused' }, 403)
  } catch {
    return json({ error: 'cross-site request refused' }, 403)
  }
  return null
}

const hits = new Map<string, { n: number; resetAt: number }>()

export function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  if (hits.size > 5000) {
    for (const [entryKey, entry] of hits) {
      if (now > entry.resetAt) hits.delete(entryKey)
    }
  }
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

export function boundedText(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max + 1)
}

export function publicError(error: unknown): string {
  if (error instanceof BazaarError) return error.message
  const message = error instanceof Error ? error.message : ''
  if (!message || message.length > 180) return 'request failed'
  if (/sql|sqlite|postgres|neon|econn|enoent|password_hash|database_url|postgres_url|secret|stack|https?:\/\/|\/tmp\/|\.sqlite/i.test(message)) {
    return 'request failed'
  }
  return message
}
