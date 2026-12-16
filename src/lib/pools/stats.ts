import { isDeniedAssetId } from '@/lib/denied-assets'
import { isXmrAssetId } from '@/lib/xmr'

// Shapes public Midgard and THORNode pool documents into the /pools table.
// Midgard carries 24h volume, APR, APY, and earnings. THORNode carries depth,
// status, savers, and synths, and is the fallback when Midgard does not answer.
// Amounts on both documents are 1e8 base units. APR and APY are fractions.

const BASE = 1e8

const CHAIN_ICON: Record<string, string> = {
  ADA: 'ada',
  ARB: 'arb',
  ATOM: 'gaia',
  AVAX: 'avax',
  BASE: 'base',
  BCH: 'bch',
  BSC: 'bsc',
  BTC: 'btc',
  DASH: 'dash',
  DOGE: 'doge',
  ETH: 'eth',
  GAIA: 'gaia',
  LTC: 'ltc',
  SOL: 'sol',
  THOR: 'thor',
  TRON: 'tron',
  XMR: 'xmr',
  XRP: 'xrp',
  ZEC: 'zec'
}

export type PoolRow = {
  asset: string
  chain: string
  ticker: string
  icon: string | null
  status: string
  depthUsd: number
  volume24hUsd: number | null
  /** Fraction, 0.12 means 12%. Null when the source did not report it. */
  apr: number | null
  apy: number | null
  earningsUsd: number | null
  saversApr: number | null
  saversDepthUsd: number | null
  synthSupplyUsd: number | null
  synthMintPaused: boolean
  tradingHalted: boolean
  xmr: boolean
}

export const POOL_SORTS = ['depth', 'volume', 'apr', 'apy', 'earnings', 'asset', 'status'] as const
export type PoolSort = (typeof POOL_SORTS)[number]

type RawPool = Record<string, unknown>

function asRecord(value: unknown): RawPool | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as RawPool
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string' || !value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function units(value: unknown): number | null {
  const parsed = num(value)
  return parsed === null ? null : parsed / BASE
}

function assetParts(asset: string): { chain: string; ticker: string } {
  const separator = asset.includes('/') ? '/' : '.'
  const [chainRaw, restRaw] = asset.split(separator)
  const chain = (chainRaw || asset).toUpperCase()
  const ticker = (restRaw || chainRaw || asset).split('-')[0]?.toUpperCase() || chain
  return { chain, ticker }
}

function statusOf(row: RawPool): string {
  const raw = typeof row.status === 'string' ? row.status.trim().toLowerCase() : ''
  return raw || 'unknown'
}

function assetPriceUsd(row: RawPool, runeUnits: number | null, runePriceUsd: number): number | null {
  const direct = num(row.assetPriceUSD)
  if (direct !== null && direct > 0) return direct
  const assetUnits = units(row.assetDepth) ?? units(row.balance_asset)
  if (assetUnits && assetUnits > 0 && runeUnits && runeUnits > 0 && runePriceUsd > 0) return (runeUnits / assetUnits) * runePriceUsd
  return null
}

function rowFrom(row: RawPool, runePriceUsd: number): PoolRow | null {
  const asset = typeof row.asset === 'string' ? row.asset.trim() : ''
  if (!asset || isDeniedAssetId(asset)) return null
  const { chain, ticker } = assetParts(asset)
  const runeUnits = units(row.runeDepth) ?? units(row.balance_rune)
  const depthUsd = runeUnits !== null && runePriceUsd > 0 ? runeUnits * runePriceUsd * 2 : 0
  const volumeUnits = units(row.volume24h)
  const price = assetPriceUsd(row, runeUnits, runePriceUsd)
  const saversUnits = units(row.saversDepth) ?? units(row.savers_depth)
  const synthUnits = units(row.synthSupply) ?? units(row.synth_supply)
  const earningsUnits = units(row.earnings)
  const iconName = CHAIN_ICON[chain]
  return {
    asset,
    chain,
    ticker,
    icon: iconName ? `/networks/${iconName}.svg` : null,
    status: statusOf(row),
    depthUsd,
    volume24hUsd: volumeUnits !== null && runePriceUsd > 0 ? volumeUnits * runePriceUsd : null,
    apr: num(row.annualPercentageRate),
    apy: num(row.poolAPY),
    earningsUsd: earningsUnits !== null && runePriceUsd > 0 ? earningsUnits * runePriceUsd : null,
    saversApr: num(row.saversAPR),
    saversDepthUsd: saversUnits !== null && price !== null ? saversUnits * price : saversUnits === null ? null : null,
    synthSupplyUsd: synthUnits !== null && price !== null ? synthUnits * price : null,
    synthMintPaused: row.synth_mint_paused === true,
    tradingHalted: row.trading_halted === true,
    xmr: isXmrAssetId(asset)
  }
}

function poolList(value: unknown): RawPool[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    const row = asRecord(item)
    return row ? [row] : []
  })
}

/**
 * Prefer Midgard when it returned pools. THORNode is the fallback and does not
 * invent 24h volume, APR, APY, or earnings. ZEC is dropped. XMR stays when a
 * real pool document names it.
 */
export function mapPoolStats(input: { midgardPools?: unknown; thorPools?: unknown; runePriceUsd: number }): PoolRow[] {
  const price = Number.isFinite(input.runePriceUsd) && input.runePriceUsd > 0 ? input.runePriceUsd : 0
  const midgard = poolList(input.midgardPools)
  const source = midgard.length ? midgard : poolList(input.thorPools)
  const rows = source.flatMap(row => {
    const mapped = rowFrom(row, price)
    return mapped ? [mapped] : []
  })
  return rows.sort((a, b) => b.depthUsd - a.depthUsd || a.asset.localeCompare(b.asset))
}

export function parsePoolSort(value: string | undefined): PoolSort {
  return (POOL_SORTS as readonly string[]).includes(value ?? '') ? (value as PoolSort) : 'depth'
}

export function parseSortDir(value: string | undefined, sort: PoolSort): 'asc' | 'desc' {
  if (value === 'asc' || value === 'desc') return value
  return sort === 'asset' || sort === 'status' ? 'asc' : 'desc'
}

export function sortPoolRows(rows: PoolRow[], sort: PoolSort, direction: 'asc' | 'desc'): PoolRow[] {
  const sign = direction === 'asc' ? 1 : -1
  const value = (row: PoolRow): number | string => {
    if (sort === 'volume') return row.volume24hUsd ?? Number.NEGATIVE_INFINITY
    if (sort === 'apr') return row.apr ?? Number.NEGATIVE_INFINITY
    if (sort === 'apy') return row.apy ?? Number.NEGATIVE_INFINITY
    if (sort === 'earnings') return row.earningsUsd ?? Number.NEGATIVE_INFINITY
    if (sort === 'asset') return row.asset
    if (sort === 'status') return row.status
    return row.depthUsd
  }
  return [...rows].sort((a, b) => {
    const left = value(a)
    const right = value(b)
    if (typeof left === 'string' || typeof right === 'string') return String(left).localeCompare(String(right)) * sign
    if (left === right) return a.asset.localeCompare(b.asset)
    return (left - right) * sign
  })
}

export function poolTotals(rows: PoolRow[]): { tvlUsd: number; volume24hUsd: number | null; count: number } {
  const volumeKnown = rows.some(row => row.volume24hUsd !== null)
  return {
    tvlUsd: rows.reduce((sum, row) => sum + row.depthUsd, 0),
    volume24hUsd: volumeKnown ? rows.reduce((sum, row) => sum + (row.volume24hUsd ?? 0), 0) : null,
    count: rows.length
  }
}

export function formatUsd(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(2)}b`
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(2)}m`
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}k`
  return `${sign}$${abs.toFixed(0)}`
}

export function formatRunePrice(value: number | null | undefined): string {
  if (typeof value !== 'number' || !(value > 0) || !Number.isFinite(value)) return '—'
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
}

export function formatRatio(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return `${(value * 100).toFixed(2)}%`
}

export function poolStatsNote(input: { midgard: boolean; thornode: boolean; rows: PoolRow[] }): string {
  const xmr = input.rows.some(row => row.xmr)
    ? ' An XMR pool is listed because THORChain published it. Leprechaun Swap does not swap XMR on THORChain. XMR on the Private tab is a separate route through kyc.rip.'
    : ''
  const zec = ' ZEC is omitted because this site does not list it.'
  if (input.midgard) return `Depth, 24h volume, APR, APY, and earnings are read from public Midgard. Chain pauses are read from THORNode.${zec}${xmr}`
  if (input.thornode) {
    return `Midgard did not answer. Depth, status, savers, and synth supply are read from THORNode. 24h volume, APR, APY, and earnings stay blank until Midgard answers.${zec}${xmr}`
  }
  return `Pool data was not available.${zec}`
}
