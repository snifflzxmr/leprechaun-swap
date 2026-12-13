// Shapes for the stuck-swap diagnosis. The function that fills these reads
// THORNode and Midgard documents; it does not fetch them.

export type RescueCase =
  | 'complete'
  | 'not_observed'
  | 'awaiting_confirmations'
  | 'below_dust'
  | 'below_minimum'
  | 'memo_missing'
  | 'memo_invalid'
  | 'price_limit_refund'
  | 'refunded'
  | 'chain_halted'
  | 'signing_paused'
  | 'outbound_queued'
  | 'outbound_delayed'
  | 'streaming'
  | 'expired_vault'
  | 'cex_refund'
  | 'router_edge'
  | 'unsupported_asset'
  | 'in_progress'
  | 'unknown'
  | 'refused'

export type RouterProblem = 'direct_to_vault' | 'plain_to_router' | 'old_router' | 'reverted'

export type VaultState = 'current' | 'active' | 'inactive' | 'router' | 'old_router' | 'unknown'

export type EvidenceLink = { label: string; href: string }

export type RescueHint = {
  hash?: string
  destination?: string
  memo?: string
  asset?: string
  amount?: string
  sentFromExchange?: boolean
  evmReverted?: boolean
  noMemo?: boolean
}

// A bundle of public documents plus what the visitor typed. `statusUnavailable`
// means the status request failed. An empty 200 body is a real "not observed"
// document, so that flag stays false.
export type RescueBundle = {
  txStatus?: unknown
  actions?: unknown
  streaming?: unknown
  inbound?: unknown
  vaults?: unknown
  mimir?: unknown
  pools?: unknown
  outboundQueue?: unknown
  scheduledQueue?: unknown
  queue?: unknown
  height?: number
  // Live THORChain block interval in milliseconds, from /thorchain/network.
  // Absent when that read failed; diagnosis then uses mimir BLOCKTIMEMS or 6s.
  blockTimeMs?: unknown
  hint?: RescueHint
  statusUnavailable?: boolean
  actionsUnavailable?: boolean
}

export type Diagnosis = {
  caseId: RescueCase
  chain?: string
  outboundChain?: string
  asset?: string
  ticker?: string
  amount?: string
  memo?: string
  reason?: string
  fromAddress?: string
  refundAddress?: string
  destination?: string
  currentInbound?: string
  router?: string
  hash?: string
  refundHash?: string
  outboundHash?: string
  etaSeconds?: number
  etaNote?: 'confirmations' | 'delay' | 'streaming'
  // Interval used to turn a streaming swap's remaining blocks into etaSeconds.
  blockTimeMs?: number
  streamingCount?: number
  streamingQuantity?: number
  streamingInterval?: number
  failedSwapReasons?: string[]
  blocksSinceScheduled?: number
  scheduledHeight?: number
  queueDepth?: number
  dust?: string
  outboundFee?: string
  utxo?: boolean
  evm?: boolean
  refundPending?: boolean
  routerProblem?: RouterProblem
  vaultState?: VaultState
  sourcesDown?: boolean
  sentFromExchange?: boolean
  evidence: EvidenceLink[]
}

export type RescueView = {
  caseId: RescueCase
  tone: 'ok' | 'wait' | 'warn' | 'bad' | 'unknown'
  title: string
  paragraphs: string[]
  eta?: string
  steps: string[]
  checks: string[]
  evidence: EvidenceLink[]
  template?: { subject: string; body: string }
  notices: string[]
}
