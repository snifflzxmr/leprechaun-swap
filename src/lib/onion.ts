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

// Runs in the document head before paint. It only sets an attribute on <html>,
// which already opts out of hydration warnings (the theme script changes that
// same element). The button and the "already on the onion site" badge are both
// in the server HTML; CSS shows one of them from this attribute, so the first
// client render matches the server.
export const onionHostInitScript = `(function(){try{if(location.hostname.endsWith('.onion'))document.documentElement.setAttribute('data-onion','')}catch(e){}})();`
