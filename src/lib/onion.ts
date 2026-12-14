// The public Tor mirror. One hostname, overridable at build time, so the
// header, the copy dialog, and Onion-Location cannot drift apart.
// NEXT_PUBLIC_ so the button and the response header use the same value.
// The address is not a secret.

export const ONION_HOST_DEFAULT = 'leprecha4x6re2nyn4vsdj6st6kontreavrrkrgxr3tgi2pzouteq6ad.onion'

const ONION_HOST_PATTERN = /^[a-z2-7]{56}\.onion$/

export function onionHost(): string {
  const raw = process.env.NEXT_PUBLIC_ONION_HOST?.trim().toLowerCase()
  if (!raw) return ONION_HOST_DEFAULT

  let host = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
  host = (host.split('/')[0] ?? '').split('@').pop() ?? ''
  host = host.replace(/:\d+$/, '').replace(/\.$/, '')

  return ONION_HOST_PATTERN.test(host) ? host : ONION_HOST_DEFAULT
}

export function onionOrigin(): string {
  return `http://${onionHost()}`
}

export function onionUrl(pathname = '/', search = ''): string {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`
  const query = search ? (search.startsWith('?') ? search : `?${search}`) : ''
  return `${onionOrigin()}${path}${query}`
}

export function hostnameIsOnion(hostname: string): boolean {
  return hostname.trim().toLowerCase().replace(/\.$/, '').endsWith('.onion')
}

// The public clearnet names. Kept beside PRIMARY_HOST in src/config.ts.
const CLEARNET_SITE_HOSTS = new Set(['www.leprechaunswap.io', 'leprechaunswap.io'])

export function requestHostname(hostHeader: string | null | undefined): string {
  const raw = (hostHeader ?? '').split(',')[0]?.trim().toLowerCase() ?? ''
  let host = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
  host = (host.split('/')[0] ?? '').split('@').pop() ?? ''
  return host.replace(/:\d+$/, '').replace(/\.$/, '')
}

// Logo target. A path, so the click stays on the host that served the page,
// whether that host is the clearnet site, a preview, or the onion mirror.
// The hostname argument is the request host; it does not select another origin.
export function logoHref(hostname?: string | null): string {
  void requestHostname(hostname)
  return '/'
}

// Absolute origin for a link a visitor will open or copy. The configured
// onion mirror stays on http://<onion>. Every other host keeps fallback,
// which is the allowlisted clearnet, preview, or local origin. A different
// .onion is not this mirror and does not get reflected.
export function browsingOrigin(hostHeader: string | null | undefined, fallback: string): string {
  const name = requestHostname(hostHeader)
  if (name && name === onionHost()) return onionOrigin()
  return fallback
}

function isAllowlistedSiteHost(hostname: string): boolean {
  return hostname === onionHost() || CLEARNET_SITE_HOSTS.has(hostname)
}

// A path the browser can open on the current host. Rejects a second slash,
// a backslash, or userinfo, which would leave this origin.
function allowlistedPath(url: URL): string | null {
  if (url.username || url.password) return null
  const path = url.pathname
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null
  if (url.search.includes('\\') || url.hash.includes('\\')) return null
  return `${path}${url.search}${url.hash}`
}

// In-page target. A path stays a path. An absolute URL is in-page only when
// its hostname is exactly the onion mirror or a clearnet site name. The
// result is that path, never the request host and never the original URL.
export function inPagePath(href: string): string | null {
  if (href.startsWith('/') && !href.startsWith('//') && !href.includes('\\')) return href
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  const host = url.hostname.replace(/\.$/, '').toLowerCase()
  if (!isAllowlistedSiteHost(host)) return null
  return allowlistedPath(url)
}

// Same script as src/lib/tor-context.ts. Kept as a copy so this module stays
// free of a sibling import (the test runner and the typechecker disagree on
// the .ts suffix). The Tor test asserts the two strings match.
export const onionHostInitScript = `(function(){try{
var host=(location.hostname||'').replace(/\\.$/,'').toLowerCase();
var onion=host.endsWith('.onion');
if(onion)document.documentElement.setAttribute('data-onion','');
var ua=navigator.userAgent||'';
var announced=ua.indexOf('TorBrowser')!==-1||ua.indexOf('Tor Browser')!==-1;
var firefox=ua.indexOf('Firefox/')!==-1&&ua.indexOf('Seamonkey')===-1;
var w=window;
var noRtc=!w.RTCPeerConnection&&!w.webkitRTCPeerConnection&&!w.mozRTCPeerConnection;
if(onion||announced||(firefox&&noRtc))document.documentElement.setAttribute('data-tor','');
}catch(e){}})();`
