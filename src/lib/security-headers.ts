// Response headers for the swap UI. The policy is static (no per-request nonce):
// Next injects inline bootstrap scripts and JSON-LD, so script-src allows
// 'unsafe-inline'. script-src-attr is none, so those scripts cannot be event
// handler attributes. External scripts are limited to the hosts the page
// actually loads. Chain RPCs are chosen by the wallet SDK and are not a fixed
// host list, so connect-src allows https and wss.
//
// The clearnet host sends this CSP. The onion mirror's proxy strips CSP before
// the response reaches Tor Browser, so upgrade-insecure-requests here does not
// apply to http://*.onion. Onion-Location is set in next.config, not here.
//
// HSTS does not set includeSubDomains. That flag would force HTTPS on every
// name under leprechaunswap.io, and this repo cannot see whether each of those
// names already serves HTTPS.

const SCRIPT_HOSTS = ['https://connect.trezor.io']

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
    "script-src-attr 'none'",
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
      value: [
        'accelerometer=()',
        'camera=()',
        'geolocation=()',
        'gyroscope=()',
        'magnetometer=()',
        'microphone=()',
        'payment=()',
        'usb=(self)',
        'hid=(self)',
        'serial=()',
        'bluetooth=()',
        'clipboard-write=(self)',
        'display-capture=()',
        'interest-cohort=()',
        'browsing-topics=()',
        'join-ad-interest-group=()',
        'run-ad-auction=()',
        'attribution-reporting=()'
      ].join(', ')
    },
    // Popups (WalletConnect, hardware wallets) keep window.opener. A stricter
    // same-origin policy would drop that and break the connect flow.
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
    { key: 'X-DNS-Prefetch-Control', value: 'off' },
    { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000' }
  ]
}

export function documentSecurityHeaders(allowFraming: boolean): SecurityHeader[] {
  const headers: SecurityHeader[] = [...baselineSecurityHeaders(), { key: 'Content-Security-Policy', value: contentSecurityPolicy(allowFraming) }]
  if (!allowFraming) headers.push({ key: 'X-Frame-Options', value: 'DENY' })
  return headers
}
