// Response headers for the swap UI. The policy is static (no per-request nonce):
// Next injects inline bootstrap scripts, JSON-LD, and the analytics snippets,
// so script-src allows 'unsafe-inline'. External scripts are limited to the
// hosts the page actually loads. Chain RPCs are chosen by the wallet SDK and
// are not a fixed host list, so connect-src allows https and wss.
//
// HSTS does not set includeSubDomains. That flag would force HTTPS on every
// name under leprechaunswap.io, and this repo cannot see whether each of those
// names already serves HTTPS.

const SCRIPT_HOSTS = [
  'https://www.googletagmanager.com',
  'https://www.google-analytics.com',
  'https://ssl.google-analytics.com',
  'https://static.ads-twitter.com',
  'https://connect.trezor.io'
]

const FRAME_HOSTS = [
  'https://verify.walletconnect.com',
  'https://verify.walletconnect.org',
  'https://secure.walletconnect.com',
  'https://secure.walletconnect.org',
  'https://*.walletconnect.com',
  'https://*.walletconnect.org',
  'https://connect.trezor.io',
  'https://*.trezor.io'
]

const CHAT_HOSTS = ['https://app.chatwoot.com', 'https://support.thorchain.org']

function extraOrigins(): string[] {
  const raw = process.env.NEXT_PUBLIC_CHATWOOT_BASE_URL?.trim()
  if (!raw) return []
  try {
    return [new URL(raw).origin]
  } catch {
    return []
  }
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))]
}

export function contentSecurityPolicy(allowFraming: boolean): string {
  const dev = process.env.NODE_ENV !== 'production'
  const chat = extraOrigins()
  const script = unique(["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : []), ...SCRIPT_HOSTS, ...CHAT_HOSTS, ...chat])
  const frame = unique(["'self'", ...FRAME_HOSTS, ...CHAT_HOSTS, ...chat])

  const directives = [
    "default-src 'self'",
    `script-src ${script.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https: wss:",
    `frame-src ${frame.join(' ')}`,
    "worker-src 'self' blob:",
    "media-src 'self' data: blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(allowFraming ? [] : ["frame-ancestors 'none'"]),
    'upgrade-insecure-requests'
  ]

  return directives.join('; ')
}

export type SecurityHeader = { key: string; value: string }

export function baselineSecurityHeaders(): SecurityHeader[] {
  return [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      value: 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(self), hid=(self), serial=(), bluetooth=(), clipboard-write=(self)'
    },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000' }
  ]
}

export function documentSecurityHeaders(allowFraming: boolean): SecurityHeader[] {
  const headers: SecurityHeader[] = [...baselineSecurityHeaders(), { key: 'Content-Security-Policy', value: contentSecurityPolicy(allowFraming) }]
  if (!allowFraming) headers.push({ key: 'X-Frame-Options', value: 'DENY' })
  return headers
}
