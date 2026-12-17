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
  sui: { chain: Chain.Sui, ticker: 'SUI', decimals: 9, network: 'Mainnet' }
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

// TON and its gram alias, on every network kyc.rip lists. Native ton/Mainnet is
// this app's TON.TON. gram/TON, and the Ethereum and BSC wrappers, have no
// no-KYC, no-log route either. A row or a mark would only offer a dead quote.
const isUnquotedTon = (ticker: string) => {
  const symbol = ticker.toLowerCase()
  return symbol === 'ton' || symbol === 'gram'
}

const isXmrTicker = (ticker: string) => ticker.toLowerCase() === 'xmr'
const XMR_CHAIN = 'XMR' as Chain
const XMR_DECIMALS = 12
const isZanoTicker = (ticker: string) => ticker.toLowerCase() === 'zano'
const ZANO_CHAIN = 'ZANO' as Chain
const ZANO_DECIMALS = 12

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
  // TON and gram, including the native TON.TON row and the wrapped listings.
  if (isUnquotedTon(ticker)) return {}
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
  // kyc.rip lists native Zano as ticker zano on Mainnet. A row whose network is
  // "ZANO" is a token on that chain (for example FUSD) and is not this coin.
  if (isZanoTicker(ticker)) {
    if (network !== 'Mainnet') return {}
    const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim().slice(0, 80) : 'Zano'
    return {
      mark: { chain: ZANO_CHAIN, ticker: 'ZANO' },
      asset: {
        chain: ZANO_CHAIN,
        ticker: 'ZANO',
        identifier: 'ZANO.ZANO',
        decimals: ZANO_DECIMALS,
        name,
        logoURI: '/networks/zano.svg',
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
// ZANO maps only as ZANO.ZANO.
export function pairFromIdentifier(id: string): AssetPair | null {
  const [chain, rest] = id.split('.')
  if (!chain || !rest) return null
  const ticker = rest.split('-')[0]?.trim()
  if (!ticker) return null
  const upperChain = chain.toUpperCase()
  const lower = ticker.toLowerCase()
  if (upperChain === 'XMR' && lower === 'xmr' && !rest.includes('-')) return { ticker: 'xmr', network: 'Mainnet' }
  if (isXmrTicker(ticker) || upperChain === 'XMR') return null
  if (upperChain === 'ZANO' && lower === 'zano' && !rest.includes('-')) return { ticker: 'zano', network: 'Mainnet' }
  if (isZanoTicker(ticker) || upperChain === 'ZANO') return null
  // TON.TON, jettons on TON, and wrapped ton/gram on other chains.
  if (upperChain === 'TON' || isUnquotedTon(ticker)) return null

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

// Card status written onto the transaction. `not_started` is still the deposit step.
// `pending` here means kyc.rip has confirmed the deposit (CONFIRMING), which is the
// opposite of a memoless tracker's `pending` — that one means "moved past waiting".
export type PrivateCardStatus = 'not_started' | 'pending' | 'swapping' | 'completed' | 'failed' | 'expired' | 'refunded'

export type PrivateStatusLabel = 'waiting for deposit' | 'payment detected' | 'swapping' | 'completed' | 'failed' | 'expired' | 'refunded'

export type PrivateStatusMapping = {
  status: PrivateCardStatus
  view: SwapViewStatus
  detail: StatusDetail
  depositSeen: boolean
  label: PrivateStatusLabel
}

export type PrivateTracking = PrivateStatusMapping & {
  hash?: string
  outHash?: string
}

const CARD_STATUS = new Set<PrivateCardStatus>(['not_started', 'pending', 'swapping', 'completed', 'failed', 'expired', 'refunded'])
const SEEN_CARD = new Set<PrivateCardStatus>(['pending', 'swapping', 'completed', 'refunded'])

// kyc.rip: WAITING is "awaiting deposit". Anything we do not explicitly know is the
// same state. A fresh order, `new`, `created`, and `pending` are not a detected payment.
function waitingMapping(): PrivateStatusMapping {
  return { status: 'not_started', view: 'pending', detail: 'awaiting', depositSeen: false, label: 'waiting for deposit' }
}

function statusToken(status: unknown): string {
  if (typeof status !== 'string') return ''
  return status.trim().toUpperCase().replace(/[\s-]+/g, '_')
}

export function mapPrivateStatus(status: unknown): PrivateStatusMapping {
  switch (statusToken(status)) {
    case 'CONFIRMING':
    case 'CONFIRMATION':
    case 'DEPOSIT_RECEIVED':
    case 'DEPOSITED':
      return { status: 'pending', view: 'confirming', detail: 'confirming', depositSeen: true, label: 'payment detected' }
    case 'EXCHANGING':
    case 'ANONYMIZING':
      return { status: 'swapping', view: 'pending', detail: 'outbound', depositSeen: true, label: 'swapping' }
    case 'SENDING':
      return { status: 'swapping', view: 'pending', detail: 'outbound', depositSeen: true, label: 'swapping' }
    case 'FINISHED':
    case 'COMPLETED':
    case 'COMPLETE':
      return { status: 'completed', view: 'completed', detail: 'completed', depositSeen: true, label: 'completed' }
    case 'FAILED':
    case 'FAIL':
      return { status: 'failed', view: 'failed', detail: 'failed', depositSeen: false, label: 'failed' }
    case 'REFUNDED':
    case 'REFUND':
      return { status: 'refunded', view: 'refunded', detail: 'refunded', depositSeen: true, label: 'refunded' }
    case 'EXPIRED':
      return { status: 'expired', view: 'failed', detail: 'failed', depositSeen: false, label: 'expired' }
    default:
      return waitingMapping()
  }
}

// True only for a card status that means kyc.rip has confirmed the deposit.
// A hash on its own does not count: the amount, the memo, and the deposit address
// are already filled in when the order is created.
export function privateDepositDetected(status: string | undefined): boolean {
  return status === 'pending' || status === 'swapping' || status === 'completed' || status === 'refunded'
}

const HEX_TX = /^(?:0x)?[0-9a-fA-F]{64}$/
const SOL_SIG = /^[1-9A-HJ-NP-Za-km-z]{87,88}$/

function distractorText(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'string') return value.trim()
  return ''
}

// An inbound chain transaction. Deposit amounts, memos, destination tags, and the
// deposit address are rejected, including when a provider echoes one of them as txIn.
export function chainTxId(value: unknown, distractors: readonly unknown[] = []): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (!HEX_TX.test(text) && !SOL_SIG.test(text)) return undefined
  for (const item of distractors) {
    if (distractorText(item) === text) return undefined
  }
  return text
}

function orderDistractors(record: Record<string, unknown>): unknown[] {
  return [
    record.depositAddress,
    record.depositMemo,
    record.depositAmount,
    record.depositAmountExact,
    record.fromAmount,
    record.toAmount,
    record.destination,
    record.address_user,
    record.id,
    record.trade_id,
    record.memo
  ]
}

// Maps one kyc.rip order, raw or already parsed, onto the deposit step and the status pages.
export function presentPrivateOrder(record: object | null | undefined): PrivateTracking {
  if (!record) return waitingMapping()
  const fields = record as Record<string, unknown>
  const mapped = mapPrivateStatus(fields.status)
  const distractors = orderDistractors(fields)
  const hash = chainTxId(fields.txIn ?? fields.tx_in, distractors)
  const outHash = chainTxId(fields.txOut ?? fields.tx_out, distractors)
  // A real inbound transaction means the deposit landed, even if the status word is still behind.
  if (hash && mapped.status === 'not_started') {
    return { status: 'pending', view: 'confirming', detail: 'confirming', depositSeen: true, label: 'payment detected', hash, outHash }
  }
  if (mapped.depositSeen) return { ...mapped, hash, outHash }
  return { ...mapped, outHash }
}

export type PrivatePoll =
  | { apply: false }
  | { apply: true; status: PrivateCardStatus; depositSeen: boolean; hash?: string }

// What one /api/private/status response is allowed to do to the deposit screen.
// A network error, an unknown status, or a body with no explicit depositSeen flag
// must not take the address and QR down. `depositSeen` has to be boolean true —
// a missing flag is the old bug, where WAITING came back as `pending`.
export function privatePollResult(input: { ok: boolean; body: unknown }): PrivatePoll {
  if (!input.ok) return { apply: false }
  const body = input.body
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { apply: false }
  const record = body as Record<string, unknown>
  if (typeof record.error === 'string' && record.error.trim()) return { apply: false }
  if (typeof record.status !== 'string' || !CARD_STATUS.has(record.status as PrivateCardStatus)) return { apply: false }
  const status = record.status as PrivateCardStatus
  if (record.depositSeen !== true || !SEEN_CARD.has(status)) {
    if (status === 'failed' || status === 'expired') return { apply: true, status, depositSeen: false }
    return { apply: true, status: 'not_started', depositSeen: false }
  }
  return { apply: true, status, depositSeen: true, hash: chainTxId(record.hash) }
}

export type DepositStep = 'visible' | 'detected' | 'terminal' | 'unchanged'

// `unchanged` means the poll wrote nothing, so a visible deposit step stays up.
export function depositStepAfterPoll(input: { ok: boolean; body: unknown }): DepositStep {
  const decision = privatePollResult(input)
  if (!decision.apply) return 'unchanged'
  if (decision.depositSeen && privateDepositDetected(decision.status)) return 'detected'
  if (decision.status === 'failed' || decision.status === 'expired') return 'terminal'
  return 'visible'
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
