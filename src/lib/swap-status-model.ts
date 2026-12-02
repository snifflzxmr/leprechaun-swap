// Public swap status for a transaction hash. Native swaps are read from the
// same index and status endpoints the rest of the app already uses. A private
// order is read through the aggregator /track route, which is the same call
// the in-app history uses, and only when the server holds the aggregator key.

export type SwapViewStatus = 'pending' | 'confirming' | 'completed' | 'refunded' | 'failed'

export type StatusDetail = 'pending' | 'confirming' | 'outbound' | 'completed' | 'refunded' | 'refunding' | 'failed'

export type StatusNetwork = 'auto' | 'maya' | 'private'

export interface StatusAmount {
  ticker: string
  caption: string
  amount?: string
  estimated?: boolean
  address?: string
}

export interface StatusLink {
  hash: string
  url?: string
}

export interface SwapStatusView {
  status: SwapViewStatus
  detail: StatusDetail
  sent: StatusAmount
  received: StatusAmount
  inbound?: StatusLink
  outbound?: StatusLink
  via?: 'maya' | 'private'
}

export type StatusLookup =
  | { kind: 'invalid' }
  | { kind: 'not_found' }
  | { kind: 'unavailable' }
  | { kind: 'private_unavailable' }
  | { kind: 'found'; swap: SwapStatusView }

type Stages = {
  inbound_observed?: { completed?: boolean; started?: boolean }
  inbound_confirmation_counted?: { completed?: boolean; remaining_confirmation_seconds?: number }
  inbound_finalised?: { completed?: boolean }
  swap_finalised?: { completed?: boolean }
  outbound_delay?: { completed?: boolean }
  outbound_signed?: { completed?: boolean }
}

type Coin = { asset?: string; amount?: string }

type IndexedAction = {
  type?: string
  status?: string
  in?: { address?: string; txID?: string; coins?: Coin[] }[]
  out?: { address?: string; txID?: string; coins?: Coin[]; affiliate?: boolean }[]
}

type NodeStatus = {
  tx?: { id?: string; chain?: string; from_address?: string; coins?: Coin[] }
  planned_out_txs?: { chain?: string; to_address?: string; coin?: Coin; refund?: boolean }[]
  out_txs?: { id?: string; chain?: string; to_address?: string; coins?: Coin[]; memo?: string }[]
  stages?: Stages
}

const HEX_HASH = /^(?:0x)?[0-9a-fA-F]{64}$/
const ORDER_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{5,79}$/

const CHAIN_LABEL: Record<string, string> = {
  ETH: 'Ethereum',
  BTC: 'Bitcoin',
  SOL: 'Solana',
  LTC: 'Litecoin',
  DOGE: 'Dogecoin',
  BCH: 'Bitcoin Cash',
  AVAX: 'Avalanche',
  BSC: 'BNB Chain',
  BASE: 'Base',
  ARB: 'Arbitrum',
  OP: 'Optimism',
  POL: 'Polygon',
  TRON: 'Tron',
  GAIA: 'Cosmos',
  XRP: 'XRP Ledger',
  DASH: 'Dash',
  ZEC: 'Zcash',
  MAYA: 'Maya'
}

// Hosts and path shapes match getExplorerTxUrl in @tcswap/core. The link text
// on the page stays neutral, so the host is the only name a visitor sees.
const EXPLORER: Record<string, { style: 'evm' | 'utxo' | 'tx' | 'xrp'; base: string }> = {
  BTC: { style: 'utxo', base: 'https://blockchair.com/bitcoin' },
  BCH: { style: 'utxo', base: 'https://www.blockchair.com/bitcoin-cash' },
  LTC: { style: 'utxo', base: 'https://blockchair.com/litecoin' },
  DOGE: { style: 'utxo', base: 'https://blockchair.com/dogecoin' },
  DASH: { style: 'utxo', base: 'https://blockchair.com/dash' },
  ZEC: { style: 'utxo', base: 'https://blockchair.com/zcash' },
  ETH: { style: 'evm', base: 'https://etherscan.io' },
  BSC: { style: 'evm', base: 'https://bscscan.com' },
  AVAX: { style: 'evm', base: 'https://snowtrace.io' },
  BASE: { style: 'evm', base: 'https://basescan.org' },
  ARB: { style: 'evm', base: 'https://arbiscan.io' },
  OP: { style: 'evm', base: 'https://optimistic.etherscan.io' },
  POL: { style: 'evm', base: 'https://polygonscan.com' },
  TRON: { style: 'utxo', base: 'https://tronscan.org' },
  SOL: { style: 'tx', base: 'https://solscan.io' },
  GAIA: { style: 'tx', base: 'https://www.mintscan.io/cosmos' },
  THOR: { style: 'tx', base: 'https://runescan.io' },
  MAYA: { style: 'tx', base: 'https://www.mayascan.org' },
  XRP: { style: 'xrp', base: 'https://livenet.xrpl.org' }
}

const CHAIN_ID_CODE: Record<string, string> = {
  bitcoin: 'BTC',
  bitcoincash: 'BCH',
  litecoin: 'LTC',
  dogecoin: 'DOGE',
  dash: 'DASH',
  zcash: 'ZEC',
  '1': 'ETH',
  '56': 'BSC',
  '43114': 'AVAX',
  '8453': 'BASE',
  '42161': 'ARB',
  '10': 'OP',
  '137': 'POL',
  solana: 'SOL',
  '728126428': 'TRON',
  'thorchain-1': 'THOR',
  'mayachain-mainnet-v1': 'MAYA',
  'cosmoshub-4': 'GAIA',
  ripple: 'XRP'
}

// Auto and Maya only accept a transaction hash. An order id is looked up when
// the visitor picks Private order, so a short string on Auto is a format error
// rather than a failed private lookup.
export function resolveLookup(input: string, network: StatusNetwork): { kind: 'invalid' } | { kind: 'tx'; hash: string } | { kind: 'private'; id: string } {
  const parsed = normalizeLookupInput(input)
  if (parsed.kind === 'invalid') return { kind: 'invalid' }
  if (network === 'private') return { kind: 'private', id: parsed.kind === 'order' ? parsed.id : parsed.hash }
  if (parsed.kind === 'tx') return parsed
  return { kind: 'invalid' }
}

export function parseNetwork(value: string | undefined): StatusNetwork {
  if (value === 'maya' || value === 'private') return value
  return 'auto'
}

export function normalizeLookupInput(input: string): { kind: 'invalid' } | { kind: 'tx'; hash: string } | { kind: 'order'; id: string } {
  let text = input.trim()
  if (!text || text.length > 300) return { kind: 'invalid' }

  if (text.startsWith('http://') || text.startsWith('https://')) {
    try {
      const url = new URL(text)
      const fragmentParts = url.hash.replace(/^#/, '').split('/').filter(Boolean)
      const pathParts = url.pathname.split('/').filter(Boolean)
      const last = fragmentParts[fragmentParts.length - 1] || pathParts[pathParts.length - 1] || ''
      text = decodeURIComponent(last).trim()
    } catch {
      return { kind: 'invalid' }
    }
  }

  if (HEX_HASH.test(text)) {
    const hex = text.slice(0, 2).toLowerCase() === '0x' ? text.slice(2) : text
    return { kind: 'tx', hash: hex.toUpperCase() }
  }
  if (ORDER_ID.test(text)) return { kind: 'order', id: text }
  return { kind: 'invalid' }
}

// Public index amounts are 1e8 base units, including tokens whose own chain uses
// fewer decimals. "100000000" is 1.
export function formatBaseAmount(amount: string | undefined): string | undefined {
  if (!amount || !/^-?\d+$/.test(amount)) return undefined
  const negative = amount.startsWith('-')
  const digits = amount.replace('-', '').replace(/^0+/, '') || '0'
  const padded = digits.padStart(9, '0')
  const whole = padded.slice(0, -8).replace(/^0+/, '') || '0'
  const frac = padded.slice(-8).replace(/0+$/, '')
  const text = frac ? `${whole}.${frac}` : whole
  return negative ? `-${text}` : text
}

export function parseAsset(raw: string | undefined): { chain: string; ticker: string } | null {
  if (!raw) return null
  const cleaned = raw.trim().replace(/~/g, '.').replace(/-/g, '.')
  const [chain, ticker] = cleaned.split('.')
  if (!chain) return null
  return { chain: chain.toUpperCase(), ticker: (ticker || chain).toUpperCase() }
}

export function assetCaption(asset: { chain: string; ticker: string }): string {
  if (asset.chain === 'THOR' || asset.chain === asset.ticker) return asset.ticker
  const label = CHAIN_LABEL[asset.chain]
  return label ? `${asset.ticker} on ${label}` : asset.ticker
}

export function explorerTxUrl(chain: string | undefined, hash: string | undefined): string | undefined {
  if (!chain || !hash) return undefined
  const bare = hash.replace(/^0x/i, '')
  if (!bare || /^0+$/.test(bare)) return undefined
  const entry = EXPLORER[chain.toUpperCase()]
  if (!entry) return undefined
  const base = entry.base.replace(/\/$/, '')
  if (entry.style === 'evm') {
    const id = hash.startsWith('0x') || hash.startsWith('0X') ? hash : `0x${hash}`
    return `${base}/tx/${id}`
  }
  if (entry.style === 'utxo') return `${base}/transaction/${hash.toLowerCase()}`
  if (entry.style === 'xrp') return `${base}/transactions/${hash}`
  const id = hash.startsWith('0x') || hash.startsWith('0X') ? hash.slice(2) : hash
  return `${base}/tx/${id}`
}

function httpsUrl(url: string | undefined): string | undefined {
  if (!url) return undefined
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString()
  } catch {
    return undefined
  }
  return undefined
}

function realHash(hash: string | undefined): string | undefined {
  if (!hash) return undefined
  const bare = hash.replace(/^0x/i, '')
  if (!bare || /^0+$/.test(bare)) return undefined
  return hash
}

export function classifySwap(input: {
  action?: { type?: string; status?: string }
  stages?: Stages
  refundPlanned?: boolean
  hasTx?: boolean
}): { status: SwapViewStatus; detail: StatusDetail } | null {
  const actionStatus = input.action?.status
  const stages = input.stages
  const refund = input.refundPlanned === true || input.action?.type === 'refund'
  const observed = stages?.inbound_observed?.completed === true || stages?.inbound_observed?.started === true || input.hasTx === true
  const inboundFinal = stages?.inbound_finalised?.completed === true
  const swapFinal = stages?.swap_finalised?.completed === true
  const confirming =
    stages?.inbound_confirmation_counted?.completed === false || (stages?.inbound_confirmation_counted?.remaining_confirmation_seconds ?? 0) > 0
  const outboundPending =
    (stages?.outbound_signed !== undefined && stages.outbound_signed.completed !== true) ||
    (stages?.outbound_delay !== undefined && stages.outbound_delay.completed !== true)

  if (actionStatus === 'failed') return { status: 'failed', detail: 'failed' }

  const success = actionStatus === 'success'
  if (refund && (success || (swapFinal && !outboundPending))) return { status: 'refunded', detail: 'refunded' }

  if (success && !outboundPending) return { status: 'completed', detail: 'completed' }
  if (swapFinal && !outboundPending && stages?.outbound_signed === undefined && stages?.outbound_delay === undefined) {
    return { status: 'completed', detail: 'completed' }
  }

  if (confirming && !inboundFinal && !swapFinal) return { status: 'confirming', detail: 'confirming' }

  if (observed || actionStatus === 'pending' || inboundFinal || swapFinal || outboundPending) {
    if (refund) return { status: 'pending', detail: 'refunding' }
    if (outboundPending && (swapFinal || success)) return { status: 'pending', detail: 'outbound' }
    if (confirming && !swapFinal) return { status: 'confirming', detail: 'confirming' }
    return { status: 'pending', detail: 'pending' }
  }

  return null
}

function amountOf(asset: { chain: string; ticker: string } | null, amount: string | undefined, estimated = false): StatusAmount {
  if (!asset) return { ticker: '—', caption: '—' }
  return {
    ticker: asset.ticker,
    caption: assetCaption(asset),
    amount: formatBaseAmount(amount),
    estimated: estimated || undefined,
    address: undefined
  }
}

function linkFor(chain: string | undefined, hash: string | undefined): StatusLink | undefined {
  const id = realHash(hash)
  if (!id) return undefined
  return { hash: id, url: explorerTxUrl(chain, id) }
}

function hasIndexedRecord(action: IndexedAction | undefined, node: NodeStatus | undefined): boolean {
  if (action?.in?.length) return true
  if (node?.tx?.from_address || node?.tx?.id) return true
  const observed = node?.stages?.inbound_observed
  return observed?.completed === true || observed?.started === true
}

export function viewFromPublicRecord(
  action: IndexedAction | undefined,
  node: NodeStatus | undefined,
  via?: 'maya'
): SwapStatusView | null {
  if (!hasIndexedRecord(action, node)) return null

  const refundMemo = (node?.out_txs ?? []).some(out => typeof out.memo === 'string' && out.memo.startsWith('REFUND'))
  const refundPlanned = (node?.planned_out_txs ?? []).some(out => out.refund) || refundMemo
  const classified = classifySwap({
    action,
    stages: node?.stages,
    refundPlanned,
    hasTx: !!node?.tx
  })
  if (!classified) return null

  const input = action?.in?.[0]
  const inputCoin = input?.coins?.[0] ?? node?.tx?.coins?.[0]
  const sentAsset = parseAsset(inputCoin?.asset)
  const userOuts = (action?.out ?? []).filter(out => !out.affiliate)
  const indexedOut = [...userOuts].reverse().find(out => realHash(out.txID)) ?? [...userOuts].reverse().find(out => out.coins?.length)
  const planned = (node?.planned_out_txs ?? []).filter(out => !out.refund)
  const plannedPayout = planned.find(out => out.chain && out.chain !== 'THOR' && out.chain !== 'MAYA') ?? planned[0]
  const nodeOut = [...(node?.out_txs ?? [])].reverse().find(out => realHash(out.id))

  const receivedCoin = indexedOut?.coins?.[0] ?? nodeOut?.coins?.[0] ?? plannedPayout?.coin
  const receivedAsset = parseAsset(receivedCoin?.asset)
  const estimated = !indexedOut?.coins?.length && !nodeOut?.coins?.length && classified.status !== 'completed'

  const sent = amountOf(sentAsset, inputCoin?.amount)
  sent.address = input?.address || node?.tx?.from_address || undefined
  const received = amountOf(receivedAsset, receivedCoin?.amount, estimated)
  received.address = indexedOut?.address || nodeOut?.to_address || plannedPayout?.to_address || undefined

  const inboundChain = node?.tx?.chain || sentAsset?.chain
  const outboundChain = nodeOut?.chain || receivedAsset?.chain
  const inbound = linkFor(inboundChain, input?.txID || node?.tx?.id)
  const outbound = linkFor(outboundChain, indexedOut?.txID || nodeOut?.id)

  return {
    status: classified.status,
    detail: classified.detail,
    sent,
    received,
    inbound,
    outbound: outbound && outbound.hash !== inbound?.hash ? outbound : undefined,
    via
  }
}

function formatTrackerAmount(amount: unknown): string | undefined {
  if (typeof amount !== 'string') return undefined
  const text = amount.trim()
  if (!/^-?\d+(\.\d+)?$/.test(text)) return undefined
  const negative = text.startsWith('-')
  const [whole, frac = ''] = text.replace('-', '').split('.')
  const trimmedFrac = frac.replace(/0+$/, '')
  const shownWhole = whole.replace(/^0+(?=\d)/, '') || '0'
  const shown = trimmedFrac ? `${shownWhole}.${trimmedFrac}` : shownWhole
  return negative ? `-${shown}` : shown
}

function mapTrackerStatus(status: unknown, tracking: unknown): { status: SwapViewStatus; detail: StatusDetail } {
  const state = typeof status === 'string' ? status : ''
  const phase = typeof tracking === 'string' ? tracking : ''
  if (state === 'refunded' || phase === 'refunded' || phase === 'partially_refunded') return { status: 'refunded', detail: 'refunded' }
  if (state === 'failed' || phase === 'dropped' || phase === 'reverted' || phase === 'retries_exceeded') {
    return { status: 'failed', detail: 'failed' }
  }
  if (state === 'completed' || phase === 'completed') return { status: 'completed', detail: 'completed' }
  if (phase === 'mempool' || phase === 'inbound') return { status: 'confirming', detail: 'confirming' }
  if (phase === 'outbound' || state === 'swapping') return { status: 'pending', detail: 'outbound' }
  return { status: 'pending', detail: 'pending' }
}

export function viewFromTracker(data: Record<string, unknown>, via?: 'private'): SwapStatusView | null {
  const fromAsset = parseAsset(typeof data.fromAsset === 'string' ? data.fromAsset : undefined)
  const toAsset = parseAsset(typeof data.toAsset === 'string' ? data.toAsset : undefined)
  const hash = typeof data.hash === 'string' ? data.hash : undefined
  if (!fromAsset && !toAsset && !hash) return null

  const classified = mapTrackerStatus(data.status, data.trackingStatus)
  const sent: StatusAmount = fromAsset
    ? { ticker: fromAsset.ticker, caption: assetCaption(fromAsset), amount: formatTrackerAmount(data.fromAmount) }
    : { ticker: '—', caption: '—' }
  if (typeof data.fromAddress === 'string') sent.address = data.fromAddress

  const received: StatusAmount = toAsset
    ? {
        ticker: toAsset.ticker,
        caption: assetCaption(toAsset),
        amount: formatTrackerAmount(data.toAmount),
        estimated: classified.status !== 'completed' || undefined
      }
    : { ticker: '—', caption: '—' }
  if (typeof data.toAddress === 'string') received.address = data.toAddress

  const legs = Array.isArray(data.legs) ? data.legs : []
  const legLink = (leg: unknown): StatusLink | undefined => {
    if (!leg || typeof leg !== 'object') return undefined
    const record = leg as { hash?: unknown; chainId?: unknown; meta?: { explorerUrl?: unknown } }
    const id = typeof record.hash === 'string' ? realHash(record.hash) : undefined
    if (!id) return undefined
    const explorer = typeof record.meta?.explorerUrl === 'string' ? record.meta.explorerUrl : undefined
    const chain = typeof record.chainId === 'string' ? CHAIN_ID_CODE[record.chainId] : undefined
    return { hash: id, url: httpsUrl(explorer) || explorerTxUrl(chain, id) }
  }

  const inbound = legLink(legs[0]) ?? (hash ? { hash, url: explorerTxUrl(fromAsset?.chain, hash) } : undefined)
  const outbound = [...legs].reverse().map(legLink).find(link => link && link.hash !== inbound?.hash)

  const provider = typeof data.provider === 'string' ? data.provider : ''
  return {
    status: classified.status,
    detail: classified.detail,
    sent,
    received,
    inbound,
    outbound,
    via: via ?? (provider === 'HOUDINI' ? 'private' : undefined)
  }
}
