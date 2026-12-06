import { ProviderName } from '@tcswap/helpers'

// Feature switch for Monero. Off unless the deploy sets this to the string "true".
// It is a visibility flag, not a secret, so it is safe in a NEXT_PUBLIC variable.
// The asset list also turns Monero on by itself when the swap service already returns it.
export function readXmrFlag(env?: Record<string, string | undefined>): boolean {
  // Direct access so Next can inline NEXT_PUBLIC_XMR_ENABLED into the browser bundle.
  const value = env ? env.NEXT_PUBLIC_XMR_ENABLED : process.env.NEXT_PUBLIC_XMR_ENABLED
  return value === 'true'
}

export function xmrUiEnabled(flag: boolean, listed: boolean): boolean {
  return flag || listed
}

export function isXmrChain(chain: string | undefined | null): boolean {
  return chain?.toUpperCase() === 'XMR'
}

/** Pool or asset ids such as XMR.XMR. A ticker that merely contains those letters does not count. */
export function isXmrAssetId(id: string | undefined | null): boolean {
  if (!id) return false
  const upper = id.toUpperCase()
  return upper === 'XMR' || upper.startsWith('XMR.') || upper.startsWith('XMR-') || upper.startsWith('XMR/') || upper.startsWith('XMR~')
}

export function tokenIsXmr(token: { chain?: string; identifier?: string }): boolean {
  return isXmrChain(token.chain) || isXmrAssetId(token.identifier)
}

/** Used only when the flag is on and the swap service has not listed XMR yet. */
export function syntheticXmrAsset() {
  return {
    chain: 'XMR' as const,
    chainId: 'xmr',
    decimals: 12,
    identifier: 'XMR.XMR',
    logoURI: '/networks/xmr.svg',
    name: 'Monero',
    providers: [ProviderName.THORCHAIN],
    ticker: 'XMR'
  }
}
