// Native Zano on the Private tab only. THORChain does not list ZANO, and this
// identifier must not be offered on the Swap or Limit tabs.

export const ZANO_DECIMALS = 12
export const ZANO_ASSET_ID = 'ZANO.ZANO'
export const ZANO_CHAIN = 'ZANO'

export function isZanoChain(chain: string | undefined | null): boolean {
  return chain?.toUpperCase() === ZANO_CHAIN
}

/** ZANO.ZANO only. A ticker that merely contains those letters does not count. */
export function isZanoAssetId(id: string | undefined | null): boolean {
  if (!id) return false
  const upper = id.toUpperCase()
  return upper === 'ZANO' || upper === ZANO_ASSET_ID
}

export function tokenIsZano(token: { chain?: string | null; identifier?: string | null; asset?: string | null }): boolean {
  return isZanoChain(token.chain) || isZanoAssetId(token.identifier) || isZanoAssetId(token.asset)
}

/**
 * A human amount with at most `decimals` fractional digits.
 * Trailing zeros are dropped. Extra fractional digits are rejected, not rounded.
 */
export function exactCoinAmount(amount: string, decimals: number): string | null {
  const trimmed = amount.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const [wholeRaw, frac = ''] = trimmed.split('.')
  if (frac.length > decimals) return null
  if (wholeRaw.length > 18) return null
  const whole = wholeRaw.replace(/^0+(?=\d)/, '') || '0'
  const kept = frac.replace(/0+$/, '')
  const text = kept ? `${whole}.${kept}` : whole
  if (text === '0') return null
  return text
}

/** Display form of a Zano amount. Keeps up to 12 fractional digits. */
export function showZanoAmount(amount: string): string {
  return exactCoinAmount(amount, ZANO_DECIMALS) ?? trimCoinAmount(amount, ZANO_DECIMALS)
}

/**
 * Cap a decimal string at `decimals` fractional digits without rounding up.
 * Used when a quote string is longer than Zano's 12 places.
 */
export function trimCoinAmount(amount: string, decimals: number): string {
  const trimmed = amount.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return trimmed
  const [wholeRaw, frac = ''] = trimmed.split('.')
  const whole = wholeRaw.replace(/^0+(?=\d)/, '') || '0'
  const kept = frac.slice(0, decimals).replace(/0+$/, '')
  return kept ? `${whole}.${kept}` : whole
}

/** Sell amount for a quote. Zano keeps the typed digits; other assets keep the shared formatter. */
export function sellAmountForAsset(
  asset: { chain?: string | null; identifier?: string | null } | undefined,
  raw: string,
  fallback: string
): string {
  if (!tokenIsZano(asset ?? {})) return fallback
  return exactCoinAmount(raw, ZANO_DECIMALS) ?? fallback
}
