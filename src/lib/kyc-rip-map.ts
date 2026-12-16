import { Chain } from '@tcswap/core'
import type { SwapViewStatus, StatusDetail } from './swap-status-model'

// Grades kyc.rip uses for "no KYC" and "no logs". Every estimate this site
// sends asks for these, and every route that is not both is dropped.
export const NO_KYC = 'A'
export const NO_LOGS = 'A'

export type KycRoute = {
  provider?: unknown
  engine?: unknown
  amount_to?: unknown
  amount_from?: unknown
  kyc?: unknown
  log_policy?: unknown
  eta?: unknown
  fixed?: unknown
  min_deposit?: unknown
  max_deposit?: unknown
}

export type KycCurrency = {
  ticker?: unknown
  network?: unknown
  name?: unknown
  memo?: unknown
  popular?: unknown
  contractAddress?: unknown
  minimum?: unknown
}

const NATIVE: Record<string, { chain: Chain; ticker: string; decimals: number; network: string }> = {
  btc: { chain: Chain.Bitcoin, ticker: 'BTC', decimals: 8, network: 'Mainnet' },
  eth: { chain: Chain.Ethereum, ticker: 'ETH', decimals: 18, network: 'Mainnet' },
  sol: { chain: Chain.Solana, ticker: 'SOL', decimals: 9, network: 'Mainnet' },
  ltc: { chain: Chain.Litecoin, ticker: 'LTC', decimals: 8, network: 'Mainnet' },
  trx: { chain: Chain.Tron, ticker: 'TRX', decimals: 6, network: 'Mainnet' },
  bnb: { chain: Chain.BinanceSmartChain, ticker: 'BNB', decimals: 18, network: 'Mainnet' },
  ada: { chain: Chain.Cardano, ticker: 'ADA', decimals: 6, network: 'Mainnet' },
  doge: { chain: Chain.Dogecoin, ticker: 'DOGE', decimals: 8, network: 'Mainnet' },
  bch: { chain: Chain.BitcoinCash, ticker: 'BCH', decimals: 8, network: 'Mainnet' },
  xrp: { chain: Chain.Ripple, ticker: 'XRP', decimals: 6, network: 'Mainnet' },
  atom: { chain: Chain.Cosmos, ticker: 'ATOM', decimals: 6, network: 'Mainnet' },
  dash: { chain: Chain.Dash, ticker: 'DASH', decimals: 8, network: 'Mainnet' },
  near: { chain: Chain.Near, ticker: 'NEAR', decimals: 24, network: 'Mainnet' },
  op: { chain: Chain.Optimism, ticker: 'OP', decimals: 18, network: 'Mainnet' },
  avax: { chain: Chain.Avalanche, ticker: 'AVAX', decimals: 18, network: 'Mainnet' },
  pol: { chain: Chain.Polygon, ticker: 'POL', decimals: 18, network: 'Mainnet' },
  sui: { chain: Chain.Sui, ticker: 'SUI', decimals: 9, network: 'Mainnet' },
  ton: { chain: Chain.Ton, ticker: 'TON', decimals: 9, network: 'Mainnet' }
}

const TOKEN_NETWORK: Record<string, { chain: Chain; network: string }> = {
  Ethereum: { chain: Chain.Ethereum, network: 'Ethereum' },
  TRC20: { chain: Chain.Tron, network: 'TRC20' },
  BSC: { chain: Chain.BinanceSmartChain, network: 'BSC' },
  Solana: { chain: Chain.Solana, network: 'Solana' },
  Polygon: { chain: Chain.Polygon, network: 'Polygon' },
  Arbitrum: { chain: Chain.Arbitrum, network: 'Arbitrum' },
  Base: { chain: Chain.Base, network: 'Base' },
  Optimism: { chain: Chain.Optimism, network: 'Optimism' },
  Avalanche: { chain: Chain.Avalanche, network: 'Avalanche' },
  TON: { chain: Chain.Ton, network: 'TON' },
  Sui: { chain: Chain.Sui, network: 'Sui' },
  Near: { chain: Chain.Near, network: 'Near' }
}

const ICON: Partial<Record<Chain, string>> = {
  [Chain.Arbitrum]: '/networks/arb.svg',
  [Chain.Avalanche]: '/networks/avax.svg',
  [Chain.Base]: '/networks/base.svg',
  [Chain.BinanceSmartChain]: '/networks/bsc.svg',
  [Chain.Bitcoin]: '/networks/btc.svg',
  [Chain.BitcoinCash]: '/networks/bch.svg',
  [Chain.Cardano]: '/networks/ada.svg',
  [Chain.Cosmos]: '/networks/gaia.svg',
  [Chain.Dash]: '/networks/dash.svg',
  [Chain.Dogecoin]: '/networks/doge.svg',
  [Chain.Ethereum]: '/networks/eth.svg',
  [Chain.Litecoin]: '/networks/ltc.svg',
  [Chain.Near]: '/networks/near.svg',
  [Chain.Optimism]: '/networks/op.svg',
  [Chain.Polygon]: '/networks/pol.svg',
  [Chain.Ripple]: '/networks/xrp.svg',
  [Chain.Solana]: '/networks/sol.svg',
  [Chain.Sui]: '/networks/sui.svg',
  [Chain.THORChain]: '/networks/thor.svg',
  [Chain.Ton]: '/networks/ton.svg',
  [Chain.Tron]: '/networks/tron.svg'
}

export type PrivateAsset = {
  chain: Chain
  ticker: string
  identifier: string
  decimals: number
  name: string
  address?: string
  logoURI?: string
  memo: boolean
  network: string
}

export type PrivateMark = { chain: Chain; ticker: string }

export function isNoKycNoLog(route: { kyc?: unknown; log_policy?: unknown }): boolean {
  return route.kyc === NO_KYC && route.log_policy === NO_LOGS
}

export function filterPrivateRoutes<T extends { kyc?: unknown; log_policy?: unknown }>(routes: readonly T[] | undefined): T[] {
  return (routes ?? []).filter(isNoKycNoLog)
}

// The caller cannot choose a looser grade. kyc and log are set here and only here.
export function estimateQuery(input: {
  from: string
  to: string
  fromNet: string
  toNet: string
  amount: string
  pin?: string
}): string {
  const query = new URLSearchParams()
  query.set('from', input.from)
  query.set('to', input.to)
  query.set('from_net', input.fromNet)
  query.set('to_net', input.toNet)
  query.set('amount', input.amount)
  query.set('kyc', NO_KYC)
  query.set('log', NO_LOGS)
  if (input.pin) query.set('pin', input.pin)
  return query.toString()
}

export function partnerKeyHeader(key: string | undefined): Record<string, string> {
  const trimmed = key?.trim()
  if (!trimmed) return {}
  return { 'X-Api-Key': trimmed }
}

const isXmrTicker = (ticker: string) => ticker.toLowerCase() === 'xmr'
const XMR_CHAIN = 'XMR' as Chain
const XMR_DECIMALS = 12

export function tokenDecimals(chain: Chain, ticker: string): number | undefined {
  const symbol = ticker.toLowerCase()
  if (symbol === 'dai') return 18
  if (symbol === 'pepe') return 18
  if (symbol === 'usdt' || symbol === 'usdc' || symbol === 'usdce') return chain === Chain.BinanceSmartChain ? 18 : 6
  return undefined
}

function cleanContract(chain: Chain, raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const address = raw.trim()
  if (!address || address.length > 128) return undefined
  if (chain === Chain.Tron) return address
  if (address.startsWith('0x')) return address.toLowerCase()
  return address
}

export function mapCurrency(row: KycCurrency): { asset?: PrivateAsset; mark?: PrivateMark } {
  const ticker = typeof row.ticker === 'string' ? row.ticker.trim() : ''
  const network = typeof row.network === 'string' ? row.network.trim() : ''
  if (!ticker || !network) return {}
  // kyc.rip lists Monero as ticker xmr on Mainnet. It is a private-tab asset only.
  if (isXmrTicker(ticker)) {
    if (network !== 'Mainnet') return {}
    const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim().slice(0, 80) : 'Monero'
    return {
      mark: { chain: XMR_CHAIN, ticker: 'XMR' },
      asset: {
        chain: XMR_CHAIN,
        ticker: 'XMR',
        identifier: 'XMR.XMR',
        decimals: XMR_DECIMALS,
        name,
        logoURI: '/networks/xmr.svg',
        memo: false,
        network: 'Mainnet'
      }
    }
  }

  if (network === 'Mainnet' || network === 'THOR') {
    if (network === 'THOR' && ticker.toLowerCase() === 'rune') {
      return nativeAsset(Chain.THORChain, 'RUNE', 8, 'THOR', row)
    }
    const native = NATIVE[ticker.toLowerCase()]
    if (!native || native.network !== 'Mainnet') return {}
    if (network !== 'Mainnet') return {}
    return nativeAsset(native.chain, native.ticker, native.decimals, 'Mainnet', row)
  }

  const tokenNet = TOKEN_NETWORK[network]
  if (!tokenNet) return {}
  const mark = { chain: tokenNet.chain, ticker: ticker.toUpperCase() }
  const address = cleanContract(tokenNet.chain, row.contractAddress)
  const decimals = address ? tokenDecimals(tokenNet.chain, ticker) : undefined
  if (!address || decimals == null) return { mark }
  const identifier = `${tokenNet.chain}.${mark.ticker}-${address}`
  return {
    mark,
    asset: {
      chain: tokenNet.chain,
      ticker: mark.ticker,
      identifier,
      decimals,
      name: typeof row.name === 'string' && row.name.trim() ? row.name.trim().slice(0, 80) : mark.ticker,
      address,
      logoURI: ICON[tokenNet.chain],
      memo: row.memo === true,
      network: tokenNet.network
    }
  }
}

function nativeAsset(chain: Chain, ticker: string, decimals: number, network: string, row: KycCurrency) {
  return {
    mark: { chain, ticker },
    asset: {
      chain,
      ticker,
      identifier: `${chain}.${ticker}`,
      decimals,
      name: typeof row.name === 'string' && row.name.trim() ? row.name.trim().slice(0, 80) : ticker,
      logoURI: ICON[chain],
      memo: row.memo === true,
      network
    } satisfies PrivateAsset
  }
}

export function catalogueFromCurrencies(rows: readonly KycCurrency[]): { assets: PrivateAsset[]; marks: PrivateMark[] } {
  const assets = new Map<string, PrivateAsset>()
  const marks = new Map<string, PrivateMark>()
  for (const row of rows) {
    const mapped = mapCurrency(row)
    if (mapped.mark) marks.set(`${mapped.mark.chain}:${mapped.mark.ticker}`, mapped.mark)
    if (mapped.asset) assets.set(mapped.asset.identifier.toLowerCase(), mapped.asset)
  }
  return { assets: [...assets.values()], marks: [...marks.values()] }
}

export type AssetPair = { ticker: string; network: string }

// Identifiers this app already uses (BTC.BTC, ETH.USDT-0x…). XMR maps only as XMR.XMR.
export function pairFromIdentifier(id: string): AssetPair | null {
  const [chain, rest] = id.split('.')
  if (!chain || !rest) return null
  const ticker = rest.split('-')[0]?.trim()
  if (!ticker) return null
  const upperChain = chain.toUpperCase()
  const lower = ticker.toLowerCase()
  if (upperChain === 'XMR' && lower === 'xmr' && !rest.includes('-')) return { ticker: 'xmr', network: 'Mainnet' }
  if (isXmrTicker(ticker) || upperChain === 'XMR') return null

  if (upperChain === Chain.THORChain && lower === 'rune') return { ticker: 'rune', network: 'THOR' }

  const native = NATIVE[lower]
  if (native && native.chain === upperChain && !rest.includes('-')) return { ticker: lower, network: native.network }

  const token = Object.values(TOKEN_NETWORK).find(item => item.chain === upperChain)
  if (!token) return null
  return { ticker: lower, network: token.network }
}

export function readTrackSecret(record: Record<string, unknown>): string | undefined {
  for (const key of ['trackSecret', 'track_secret', 'orderSecret']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return undefined
}

const TX_STATUS: Record<string, { status: 'pending' | 'swapping' | 'completed' | 'failed' | 'expired' | 'refunded'; view: SwapViewStatus; detail: StatusDetail }> = {
  WAITING: { status: 'pending', view: 'pending', detail: 'pending' },
  CONFIRMING: { status: 'pending', view: 'confirming', detail: 'confirming' },
  EXCHANGING: { status: 'swapping', view: 'pending', detail: 'outbound' },
  SENDING: { status: 'swapping', view: 'pending', detail: 'outbound' },
  FINISHED: { status: 'completed', view: 'completed', detail: 'completed' },
  FAILED: { status: 'failed', view: 'failed', detail: 'failed' },
  REFUNDED: { status: 'refunded', view: 'refunded', detail: 'refunded' },
  EXPIRED: { status: 'expired', view: 'failed', detail: 'failed' }
}

export function mapPrivateStatus(status: unknown) {
  return typeof status === 'string' ? TX_STATUS[status] : undefined
}

export function amountText(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return String(value)
  if (typeof value === 'string' && value.trim() && value !== '0') return value.trim()
  return undefined
}

export function etaSeconds(eta: unknown): number | undefined {
  const minutes = typeof eta === 'number' ? eta : typeof eta === 'string' ? Number(eta) : NaN
  if (!Number.isFinite(minutes) || minutes <= 0) return undefined
  return Math.round(minutes * 60)
}
