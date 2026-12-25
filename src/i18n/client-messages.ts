type Messages = Record<string, unknown>

// Namespaces every HTML page needs: chrome, wallet/history dialogs, and the
// swap watcher that can toast from any route.
const SHELL_NAMESPACES = [
  'menu',
  'header',
  'onion',
  'announcement',
  'footer',
  'wallet',
  'home',
  'common',
  'tx',
  'tor',
  'install',
  'xmr',
  'fortune',
  'receipt',
  'swap'
] as const

const SEND_PATHS = new Set(['/memo', '/bond', '/pool', '/thorname', '/tcy'])

function extraNamespaces(pathname: string): readonly string[] | 'all' {
  if (!pathname) return 'all'
  if (pathname === '/rescue' || pathname.startsWith('/rescue/')) return ['rescue']
  if (pathname === '/pay' || pathname.startsWith('/pay/')) return ['pay']
  if (pathname === '/status' || pathname.startsWith('/status/') || pathname === '/track' || pathname.startsWith('/track/')) return ['status']
  if (pathname === '/privacy-proof' || pathname.startsWith('/privacy-proof/')) return ['proof']
  if (SEND_PATHS.has(pathname) || [...SEND_PATHS].some(path => pathname.startsWith(`${path}/`))) return ['send']
  if (
    pathname === '/' ||
    pathname === '/widget' ||
    pathname.startsWith('/widget/') ||
    pathname.startsWith('/swap/') ||
    /^\/sell-.+-buy-.+$/.test(pathname)
  ) {
    return ['privacy', 'compare']
  }
  // Content pages still open the same chrome. Unknown routes keep the full
  // dictionary so a missed path cannot drop a key the UI needs.
  if (
    pathname === '/faq' ||
    pathname === '/signals' ||
    pathname.startsWith('/signals/') ||
    pathname === '/monero' ||
    pathname === '/about' ||
    pathname === '/leprechaun' ||
    pathname === '/privacy' ||
    pathname === '/terms' ||
    pathname === '/contact' ||
    pathname === '/developers' ||
    pathname.startsWith('/developers/') ||
    pathname === '/guides' ||
    pathname.startsWith('/guides/') ||
    pathname === '/verify' ||
    pathname === '/node' ||
    pathname === '/paper-wallet' ||
    pathname === '/pools' ||
    pathname === '/pool' ||
    pathname === '/time-machine' ||
    pathname === '/swap'
  ) {
    return []
  }
  return 'all'
}

export function clientMessagesForPath(pathname: string, messages: Messages): Messages {
  const extra = extraNamespaces(pathname)
  if (extra === 'all') return messages

  const picked: Messages = {}
  for (const key of SHELL_NAMESPACES) {
    if (key in messages) picked[key] = messages[key]
  }
  for (const key of extra) {
    if (key in messages) picked[key] = messages[key]
  }
  return picked
}
