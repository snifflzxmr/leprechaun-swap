// Outbound calls from the server. The incoming request's IP, user agent, referer,
// cookies, and authorization are not copied. Callers set only the headers the
// upstream needs (content type, the server's own API key).

const STRIPPED = [
  'authorization',
  'cookie',
  'forwarded',
  'referer',
  'referrer',
  'user-agent',
  'x-forwarded-for',
  'x-real-ip',
  'x-vercel-forwarded-for'
]

export function upstreamFetch(url: string | URL, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  for (const name of STRIPPED) headers.delete(name)

  return fetch(url, {
    ...init,
    headers,
    cache: 'no-store',
    referrerPolicy: 'no-referrer'
  })
}
