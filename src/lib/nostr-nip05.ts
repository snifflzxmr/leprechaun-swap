import { PRIMARY_HOST } from '@/config'
import { requestHostname } from '@/lib/onion'

// NIP-05 maps internet identifiers such as snifflz@leprechaunswap.io to a
// hex public key. Clients fetch /.well-known/nostr.json and refuse to follow
// redirects, so the apex host must answer this path with 200.
// https://github.com/nostr-protocol/nips/blob/master/05.md

export const NIP05_PATH = '/.well-known/nostr.json'
export const APEX_HOST = 'leprechaunswap.io'
export const NIP05_PUBKEY = 'ff71a1590724f3b691aaca27408fd05369d64e67c4aa6f533ca72537157b0f62'

export const NIP05_NAMES: Readonly<Record<string, string>> = {
  snifflz: NIP05_PUBKEY,
  _: NIP05_PUBKEY
}

export const NIP05_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Cross-Origin-Resource-Policy': 'cross-origin',
  'Cache-Control': 'public, max-age=300'
}

export function isNip05Path(pathname: string): boolean {
  return pathname === NIP05_PATH
}

export function isApexHost(hostHeader: string | null | undefined, fallbackHostname = ''): boolean {
  const host = requestHostname(hostHeader) || fallbackHostname.replace(/\.$/, '').toLowerCase()
  return host === APEX_HOST
}

export function apexCanonicalUrl(pathname: string, search: string): string {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`
  return `https://${PRIMARY_HOST}${path}${search}`
}

export function nip05Document(nameParam: string | null, nameProvided: boolean): { names: Record<string, string> } {
  if (!nameProvided) return { names: { ...NIP05_NAMES } }
  const name = (nameParam ?? '').toLowerCase()
  const pubkey = Object.hasOwn(NIP05_NAMES, name) ? NIP05_NAMES[name] : undefined
  return { names: pubkey ? { [name]: pubkey } : {} }
}
