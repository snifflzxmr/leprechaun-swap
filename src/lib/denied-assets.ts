// Assets this site does not offer as a swap from or to. THORChain still
// publishes the ZEC.ZEC pool, and the aggregator token list follows that, so
// the denylist is applied wherever those lists are loaded and on quote/swap
// requests that name the asset directly.

const DENIED_CHAINS = new Set(['ZEC'])

const SWAP_KEYS = new Set(['sellasset', 'buyasset', 'sell_asset', 'buy_asset', 'fromasset', 'toasset', 'from_asset', 'to_asset'])

const ASSET_KEYS = new Set([...SWAP_KEYS, 'asset', 'identifier', 'id', 'chain'])

const LIST_KEYS = new Set(['tokens', 'assets', 'pools'])

export function isDeniedChain(chain: string | null | undefined): boolean {
  if (!chain) return false
  const upper = chain.trim().toUpperCase()
  return upper === 'ZEC' || upper === 'ZCASH'
}

/** ZEC, ZEC.ZEC, ZEC.ZEC-SHIELDED, ZEC/ZEC, ZEC~ZEC, and any other ZEC-prefixed id. */
export function isDeniedAssetId(id: string | null | undefined): boolean {
  if (!id) return false
  const upper = id.trim().toUpperCase()
  if (!upper) return false
  if (DENIED_CHAINS.has(upper) || upper === 'ZCASH') return true
  const chain = upper.split(/[./~-]/, 1)[0] ?? ''
  return DENIED_CHAINS.has(chain)
}

export function isDeniedEntry(entry: unknown): boolean {
  if (typeof entry === 'string') return isDeniedAssetId(entry)
  if (!entry || typeof entry !== 'object') return false
  const record = entry as Record<string, unknown>
  const chain = typeof record.chain === 'string' ? record.chain : undefined
  const identifier = typeof record.identifier === 'string' ? record.identifier : undefined
  const asset = typeof record.asset === 'string' ? record.asset : undefined
  const id = typeof record.id === 'string' ? record.id : undefined
  if (isDeniedChain(chain) || isDeniedAssetId(identifier) || isDeniedAssetId(id)) return true
  if (!asset) return false
  // Pool ids carry a separator (ZEC.ZEC). A bare ticker is ZEC only when no other chain is named.
  if (asset.includes('.') || asset.includes('/') || asset.includes('~') || asset.includes('-')) return isDeniedAssetId(asset)
  if (chain) return false
  return isDeniedAssetId(asset)
}

type ScanOptions = { asset?: boolean }

function keysFor(options?: ScanOptions): Set<string> {
  return options?.asset ? ASSET_KEYS : SWAP_KEYS
}

function fieldDenied(name: string, field: unknown): boolean {
  if (typeof field === 'string') return name === 'chain' ? isDeniedChain(field) : isDeniedAssetId(field)
  if (field && typeof field === 'object') return isDeniedEntry(field)
  return false
}

/** True when a quote or swap body names a denied asset on either side. */
export function requestNamesDeniedAsset(value: unknown, options?: ScanOptions, depth = 0): boolean {
  if (depth > 8 || !value || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some(item => requestNamesDeniedAsset(item, options, depth + 1))
  const keys = keysFor(options)
  for (const [key, field] of Object.entries(value as Record<string, unknown>)) {
    const name = key.toLowerCase()
    if (keys.has(name) && fieldDenied(name, field)) return true
    if (field && typeof field === 'object' && requestNamesDeniedAsset(field, options, depth + 1)) return true
  }
  return false
}

const QUERY_NAMES = ['sellAsset', 'buyAsset', 'sell_asset', 'buy_asset', 'fromAsset', 'toAsset', 'from_asset', 'to_asset']

export function queryNamesDeniedAsset(params: { get(name: string): string | null }): boolean {
  if (QUERY_NAMES.some(key => isDeniedAssetId(params.get(key)))) return true
  const entries = (params as { entries?: () => Iterable<[string, string]> }).entries
  if (typeof entries !== 'function') return false
  for (const [key, value] of entries.call(params)) {
    if (SWAP_KEYS.has(key.toLowerCase()) && isDeniedAssetId(value)) return true
  }
  return false
}

export function stripDeniedAssets(value: unknown): { value: unknown; removed: boolean } {
  if (Array.isArray(value)) {
    const kept = value.filter(item => !isDeniedEntry(item))
    return { value: kept, removed: kept.length !== value.length }
  }
  if (!value || typeof value !== 'object') return { value, removed: false }
  const record = value as Record<string, unknown>
  let removed = false
  const next: Record<string, unknown> = {}
  for (const [key, child] of Object.entries(record)) {
    if (Array.isArray(child) && LIST_KEYS.has(key)) {
      const kept = child.filter(item => !isDeniedEntry(item))
      next[key] = kept
      if (kept.length !== child.length) removed = true
    } else if (child && typeof child === 'object' && !Array.isArray(child)) {
      const nested = stripDeniedAssets(child)
      next[key] = nested.value
      if (nested.removed) removed = true
    } else {
      next[key] = child
    }
  }
  return { value: removed ? next : value, removed }
}

/** Rewritten JSON when a token or pool list contained a denied asset, otherwise null. */
export function filterListedAssetsJson(text: string): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  const stripped = stripDeniedAssets(parsed)
  if (!stripped.removed) return null
  return JSON.stringify(stripped.value)
}
