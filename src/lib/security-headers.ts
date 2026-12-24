// Response headers for the swap UI. The HTML CSP is per request: the proxy
// generates a nonce and passes it here. script-src is 'self', that nonce, and
// 'strict-dynamic', plus the hosts the page actually loads. 'unsafe-inline' and
// https: stay in the directive as fallbacks for browsers that do not understand
// a nonce or strict-dynamic; a browser that does ignores them. script-src-attr
// is none, so those scripts cannot be event handler attributes. Chain RPCs are
// chosen by the wallet SDK and are not a fixed host list, so connect-src allows
// https and wss. Trezor runs in the connect.trezor.io popup, so this page does
// not open a socket to the local bridge.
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
    const url = new URL(raw)
    // An http origin here would put an insecure scheme in script-src and frame-src.
    if (url.protocol !== 'https:') return []
    return [url.origin]
  } catch {
    return []
  }
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))]
}

export function contentSecurityPolicy(allowFraming: boolean, nonce?: string): string {
  const dev = process.env.NODE_ENV !== 'production'
  const chat = extraOrigins()
  const hosts = unique([...SCRIPT_HOSTS, ...CHAT_HOSTS, ...chat])
  // A nonce makes modern browsers ignore 'unsafe-inline'. strict-dynamic makes
  // them ignore the host list and https: too. Both stay so an older browser,
  // which does not understand those tokens, can still run the page.
  const script = unique([
    "'self'",
    ...(nonce ? [`'nonce-${nonce}'`, "'strict-dynamic'"] : []),
    ...hosts,
    "'unsafe-inline'",
    ...(nonce ? ['https:'] : []),
    ...(dev ? ["'unsafe-eval'"] : [])
  ])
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
        'camera=(self)',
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
        'run-ad-auction=()'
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

/** Share-card images are fetched by X and other unfurlers, which are not same-origin. */
export function isShareCardPath(pathname: string): boolean {
  if (pathname === '/time-machine/card' || pathname === '/monero/card' || pathname === '/signals/card') return true
  if (pathname === '/og-image.png' || pathname === '/bazaar-og-image.png') return true
  if (pathname.startsWith('/signals/') && pathname.endsWith('/card')) return true
  return /^\/api\/bazaar\/listings\/lst_[a-z0-9]+\/cover$/.test(pathname)
}

export function corpForPath(pathname: string, allowFraming: boolean): 'cross-origin' | 'same-origin' | null {
  if (isShareCardPath(pathname)) return 'cross-origin'
  // NIP-05 clients are cross-origin web apps and must be able to read this JSON.
  if (pathname === '/.well-known/nostr.json') return 'cross-origin'
  if (allowFraming || pathname === '/widget.js') return null
  return 'same-origin'
}

export function documentSecurityHeaders(allowFraming: boolean, nonce?: string): SecurityHeader[] {
  const headers: SecurityHeader[] = [...baselineSecurityHeaders(), { key: 'Content-Security-Policy', value: contentSecurityPolicy(allowFraming, nonce) }]
  if (!allowFraming) {
    headers.push({ key: 'X-Frame-Options', value: 'DENY' })
    // Blocks other sites from embedding this response as a no-cors resource.
    // The widget must not send it: that would stop a host page from framing it.
    headers.push({ key: 'Cross-Origin-Resource-Policy', value: 'same-origin' })
  }
  return headers
}
