// Shared Cache-Control for public, identical-for-everyone responses.
//
// Vercel caches a function response only when Cache-Control includes s-maxage.
// max-age alone is a browser hint, so the function still runs for every visitor.
// Vercel-CDN-Cache-Control is set to the same shared lifetime so a request
// cookie (the locale cookie) cannot bypass that cache. These responses must
// not send Vary: Cookie or Set-Cookie.
//
// Do not use the public headers for a quote, an order, a balance, a tracking
// secret, or anything else that belongs to one visitor.

export type CdnPolicy = {
  /** Browser freshness, in seconds. */
  maxAge: number
  /** Vercel CDN freshness, in seconds. */
  sMaxAge: number
  /** How long a stale copy may be served while one origin refresh runs, in seconds. */
  swr: number
}

export const CDN = {
  /** Private-tab asset catalogue. The same A/A list for every visitor. */
  privateAssets: { maxAge: 60, sMaxAge: 300, swr: 600 },
  /** THORChain pool board. */
  pools: { maxAge: 30, sMaxAge: 60, swr: 300 },
  /** Chain pause and queue snapshot. */
  networkHealth: { maxAge: 30, sMaxAge: 60, swr: 120 },
  /** Affiliate announcement. */
  banner: { maxAge: 60, sMaxAge: 60, swr: 300 },
  /** Banner icon before a content hash is known. */
  bannerIcon: { maxAge: 60, sMaxAge: 300, swr: 600 },
  /** XMR/USD ticker. */
  xmrPrice: { maxAge: 30, sMaxAge: 60, swr: 120 },
  /** Server flag. The body is only `{ enabled }`. */
  xmrFlag: { maxAge: 30, sMaxAge: 30, swr: 30 },
  /** Fresh signal market reading. */
  signalMarket: { maxAge: 30, sMaxAge: 60, swr: 180 },
  /** Signal market served from the in-process stale copy. */
  signalMarketStale: { maxAge: 15, sMaxAge: 30, swr: 60 },
  /** Headlines. */
  signalNews: { maxAge: 60, sMaxAge: 300, swr: 600 },
  signalNewsStale: { maxAge: 30, sMaxAge: 60, swr: 300 },
  /** Historical comparison. The CDN key includes the query string. */
  timeMachine: { maxAge: 60, sMaxAge: 300, swr: 3600 },
  /** Aggregator token and provider catalogues. */
  tokenCatalog: { maxAge: 120, sMaxAge: 300, swr: 600 },
  /** Aggregator gas and spot prices. Not a swap quote. */
  spot: { maxAge: 15, sMaxAge: 30, swr: 60 },
  /** Memoless asset list. */
  memolessAssets: { maxAge: 60, sMaxAge: 300, swr: 600 },
  /** Which optional alert channels exist. Tokens are not in the body. */
  alerts: { maxAge: 60, sMaxAge: 300, swr: 3600 },
  /** RSS and Atom feeds. */
  feed: { maxAge: 120, sMaxAge: 600, swr: 3600 },
  /** Time-machine share-card PNG. The comparison is historical, so a longer cache is fine. */
  shareCard: { maxAge: 120, sMaxAge: 600, swr: 86400 },
  shareCardPreview: { maxAge: 86400, sMaxAge: 86400, swr: 86400 },
  /** Live signal share-card PNG. Same lifetime as the market reading so the card price cannot sit hours behind the page. */
  signalCard: { maxAge: 30, sMaxAge: 60, swr: 180 },
  /** Monero launch card. */
  moneroCard: { maxAge: 60, sMaxAge: 60, swr: 300 },
  /** Live Monero launch tracker. The same THORNode snapshot for every visitor. */
  moneroTracker: { maxAge: 30, sMaxAge: 60, swr: 180 },
  /** Mirrored MCP server card. */
  mcpCard: { maxAge: 60, sMaxAge: 60, swr: 300 },
  /** 308 to the canonical MCP endpoint. */
  mcpRedirect: { maxAge: 300, sMaxAge: 300, swr: 3600 },
  /** Discovery documents generated with the build. */
  discovery: { maxAge: 60, sMaxAge: 300, swr: 3600 }
} as const satisfies Record<string, CdnPolicy>

export function publicCdnHeaders(policy: CdnPolicy): Record<string, string> {
  const shared = `public, s-maxage=${policy.sMaxAge}, stale-while-revalidate=${policy.swr}`
  return {
    'Cache-Control': `public, max-age=${policy.maxAge}, s-maxage=${policy.sMaxAge}, stale-while-revalidate=${policy.swr}`,
    'Vercel-CDN-Cache-Control': shared
  }
}

/** Hashed bytes. s-maxage is what stores the response on the Vercel CDN. */
export function immutableCdnHeaders(): Record<string, string> {
  return {
    'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
    'Vercel-CDN-Cache-Control': 'public, s-maxage=31536000, immutable'
  }
}

export const NO_STORE_HEADERS: Record<string, string> = {
  'Cache-Control': 'private, no-store',
  'Vercel-CDN-Cache-Control': 'private, no-store'
}

const CATALOG_PATHS = new Set(['tokens', 'providers'])
const SPOT_PATHS = new Set(['gas', 'price'])

// A query name that can carry an address, an order, or a transaction.
const PERSONAL_QUERY = new Set([
  'address',
  'addresses',
  'destination',
  'destinationaddress',
  'refund',
  'refundaddress',
  'sender',
  'fromaddress',
  'toaddress',
  'memo',
  'recipient',
  'account',
  'pubkey',
  'publickey',
  'tx',
  'txid',
  'hash',
  'secret'
])

export function aggregatorCacheHeaders(input: {
  method: string
  path: string[]
  status: number
  searchParams: { keys(): Iterable<string> }
  callerKey: boolean
}): Record<string, string> {
  if (input.status !== 200) return NO_STORE_HEADERS
  const method = input.method.toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') return NO_STORE_HEADERS
  // An embedder's own key must not be stored and replayed for everyone else.
  if (input.callerKey) return NO_STORE_HEADERS
  const head = input.path[0]
  if (!head) return NO_STORE_HEADERS
  for (const key of input.searchParams.keys()) {
    if (PERSONAL_QUERY.has(key.toLowerCase())) return NO_STORE_HEADERS
  }
  if (CATALOG_PATHS.has(head)) return publicCdnHeaders(CDN.tokenCatalog)
  if (SPOT_PATHS.has(head)) return publicCdnHeaders(CDN.spot)
  return NO_STORE_HEADERS
}

export function memolessCacheHeaders(method: string, path: string[], status: number): Record<string, string> {
  if (status !== 200) return NO_STORE_HEADERS
  const verb = method.toUpperCase()
  if ((verb === 'GET' || verb === 'HEAD') && path.length === 1 && path[0] === 'assets') return publicCdnHeaders(CDN.memolessAssets)
  return NO_STORE_HEADERS
}
