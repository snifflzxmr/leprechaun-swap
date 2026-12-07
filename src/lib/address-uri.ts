// Pulls the address out of a wallet URI. Amount and message params are dropped
// so a scanned payment request fills the address field and nothing else.

const SCHEMES = new Set(['bitcoin', 'litecoin', 'ethereum', 'eth', 'monero', 'bitcoincash', 'dogecoin', 'dash', 'zcash', 'thorchain', 'cosmos'])

export function parseAddressUri(raw: string): { address: string } {
  const text = raw.trim()
  const colon = text.indexOf(':')
  if (colon <= 0 || text.includes('://')) return { address: text }
  const scheme = text.slice(0, colon).toLowerCase()
  if (!SCHEMES.has(scheme)) return { address: text }
  const rest = text.slice(colon + 1)
  const noQuery = rest.split('?')[0]?.split('#')[0] ?? ''
  const address = noQuery.replace(/^\/\//, '')
  return { address: address || text }
}
