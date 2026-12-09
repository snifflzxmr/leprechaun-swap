import { ProviderName } from '@tcswap/helpers'

// Server-only switch for Monero swaps. Off unless the deploy sets XMR_SWAPS_ENABLED
// to the string "true". It is not a NEXT_PUBLIC variable: the browser bundle cannot
// read it, and NEXT_PUBLIC_XMR_ENABLED does not turn swaps on.
//
// The asset list does not turn Monero on by itself. A quote, a banner, and the
// chain row appear only when this flag is on and THORChain reports XMR.XMR as
// Available with the chain not halted. See xmrSwapsOffered.

export const THOR_BASE_DECIMALS = 8
export const XMR_ASSET_ID = 'XMR.XMR'

export type XmrPoolView = { available: boolean; halted: boolean }

export function readXmrFlag(env?: Record<string, string | undefined>): boolean {
  const value = env ? env.XMR_SWAPS_ENABLED : process.env.XMR_SWAPS_ENABLED
  return value === 'true'
}

const haltedFlag = (value: boolean | string | undefined) => value === true || value === 'true'

/** Pool status from THORNode `/pools`, plus a halt from inbound_addresses or mimir. */
export function readXmrPool(
  pools: { asset?: string; status?: string }[] | null | undefined,
  inbound: { chain?: string; halted?: boolean | string }[] | null | undefined,
  mimir?: Record<string, number | undefined> | null
): XmrPoolView {
  const pool = (pools ?? []).find(row => isXmrAssetId(row.asset))
  const available = pool?.status?.toLowerCase() === 'available'
  const row = (inbound ?? []).find(item => item.chain?.toUpperCase() === 'XMR')
  const inboundHalted = !!row && haltedFlag(row.halted)
  const mimirHalted =
    !!mimir && ((mimir.HALTTRADING ?? 0) > 0 || (mimir.HALTXMRTRADING ?? 0) > 0 || (mimir.HALTXMRCHAIN ?? 0) > 0)
  return { available, halted: inboundHalted || mimirHalted }
}

/** True only when the server flag is on, the pool is Available, and XMR is not halted. */
export function xmrSwapsOffered(flag: boolean, pool: XmrPoolView): boolean {
  return flag && pool.available && !pool.halted
}

export function xmrUiEnabled(flag: boolean, pool: XmrPoolView): boolean {
  return xmrSwapsOffered(flag, pool)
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

export function tokenIsXmr(token: { chain?: string | null; identifier?: string | null; asset?: string | null }): boolean {
  return isXmrChain(token.chain) || isXmrAssetId(token.identifier) || isXmrAssetId(token.asset)
}

export function quoteNeedsXmrPath(sell?: string | null, buy?: string | null): boolean {
  return isXmrAssetId(sell) || isXmrAssetId(buy)
}

/** Drop XMR rows unless swaps are offered. Flag off leaves no asset, chain, or pool entry. */
export function withoutXmr<T extends { chain?: string | null; identifier?: string | null; asset?: string | null }>(
  rows: T[],
  enabled: boolean
): T[] {
  if (enabled) return rows
  return rows.filter(row => !tokenIsXmr(row))
}

/** The swap-form banner. Null when Monero swaps are not offered, so nothing is rendered. */
export function xmrLaunchBanner(enabled: boolean): 'ready' | null {
  return enabled ? 'ready' : null
}

/**
 * THORChain quotes every asset in 1e8 base units. Native Monero has 12 decimals;
 * digits past 8 are not a protocol amount and are rejected.
 */
export function amountToThorBase(amount: string, decimals = THOR_BASE_DECIMALS): string | null {
  const trimmed = amount.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const [whole, frac = ''] = trimmed.split('.')
  if (frac.length > decimals) return null
  if (whole.length > 18) return null
  const digits = `${whole}${frac.padEnd(decimals, '0')}`.replace(/^0+/, '') || '0'
  if (digits === '0') return null
  return digits
}

/** Used only when swaps are offered and the aggregator has not listed XMR yet. */
export function syntheticXmrAsset() {
  return {
    chain: 'XMR' as const,
    chainId: 'xmr',
    // Protocol base units, not Monero's 12 native decimals. See amountToThorBase.
    decimals: THOR_BASE_DECIMALS,
    identifier: XMR_ASSET_ID,
    logoURI: '/networks/xmr.svg',
    name: 'Monero',
    providers: [ProviderName.THORCHAIN],
    ticker: 'XMR'
  }
}
