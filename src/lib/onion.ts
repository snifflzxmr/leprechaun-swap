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
