// Outbound calls from the server. The incoming request's IP, user agent, referer,
// cookies, and authorization are not copied. Callers set only the headers the
// upstream needs (content type, the server's own API key).
//
// Redirects are not followed. A 3xx from an allowlisted host would otherwise
// be fetched next, including a link-local address, and the body would be
// returned to the caller. Link-local and cloud metadata hosts are refused
// even as the first URL. Localhost stays allowed so a local banner admin works.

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

const METADATA_HOSTS = new Set(['metadata.google.internal', 'metadata.internal'])

function ipv4(host: string): number[] | null {
  const parts = host.split('.')
  if (parts.length !== 4 || parts.some(part => part.length === 0 || part.length > 3 || !/^\d+$/.test(part))) return null
  const nums = parts.map(Number)
  if (nums.some(part => part > 255)) return null
  return nums
}

function hexGroup(value: string): number | null {
  if (value.length === 0 || value.length > 4 || !/^[0-9a-f]+$/i.test(value)) return null
  return Number.parseInt(value, 16)
}

function mappedIpv4(host: string): number[] | null {
  const lower = host.toLowerCase()
  if (!lower.startsWith('::ffff:')) return null
  const rest = lower.slice('::ffff:'.length)
  const dotted = ipv4(rest)
  if (dotted) return dotted
  const halves = rest.split(':')
  if (halves.length !== 2) return null
  const hi = hexGroup(halves[0])
  const lo = hexGroup(halves[1])
  if (hi === null || lo === null) return null
  return [(hi >> 8) & 255, hi & 255, (lo >> 8) & 255, lo & 255]
}

function isLinkLocal(parts: number[]): boolean {
  return parts[0] === 169 && parts[1] === 254
}

export function isForbiddenUpstream(target: URL): boolean {
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return true

  let host = target.hostname.toLowerCase().replace(/\.$/, '')
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1)
  if (METADATA_HOSTS.has(host) || host === 'fd00:ec2::254') return true
  if (/^fe[89ab][0-9a-f]:/i.test(host)) return true

  const v4 = ipv4(host) ?? mappedIpv4(host)
  if (!v4) return false
  if (v4[0] === 0 || isLinkLocal(v4)) return true
  return false
}

function refused(): Response {
  return new Response(null, { status: 502 })
}

export async function upstreamFetch(url: string | URL, init: RequestInit = {}) {
  let target: URL
  try {
    target = typeof url === 'string' ? new URL(url) : url
  } catch {
    return refused()
  }
  if (isForbiddenUpstream(target)) return refused()

  const headers = new Headers(init.headers)
  for (const name of STRIPPED) headers.delete(name)

  const response = await fetch(target, {
    ...init,
    headers,
    cache: 'no-store',
    redirect: 'manual',
    referrerPolicy: 'no-referrer'
  })

  if (response.status >= 300 && response.status < 400) return refused()
  return response
}
