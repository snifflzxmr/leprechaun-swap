import { resolveBlockTimeMs } from '@/lib/block-time'
import { explorerTxUrl, formatBaseAmount, parseAsset } from '@/lib/swap-status-model'
import type { Diagnosis, EvidenceLink, RescueBundle, RescueCase, RescueHint, RouterProblem, VaultState } from '@/lib/rescue/types'

// Turns THORNode and Midgard documents into one case. The order is the order
// of the questions a stuck deposit actually raises: did it revert, did it hit
// a retired vault, is the amount or the memo unusable, did the network already
// decide on a refund, is a stream or an outbound still moving, is the chain
// itself paused. A later rule does not override an earlier one. Missing
// documents stay missing — this function does not fill in a status.

const UTXO = new Set(['BTC', 'LTC', 'BCH', 'DOGE', 'DASH', 'ZEC'])
const EVM = new Set(['ETH', 'BSC', 'AVAX', 'BASE', 'ARB', 'OP', 'POL'])
const GAS: Record<string, string> = {
  ETH: 'ETH',
  BSC: 'BNB',
  AVAX: 'AVAX',
  BASE: 'ETH',
  ARB: 'ETH',
  OP: 'ETH',
  POL: 'POL',
  BTC: 'BTC',
  LTC: 'LTC',
  BCH: 'BCH',
  DOGE: 'DOGE',
  DASH: 'DASH',
  ZEC: 'ZEC',
  THOR: 'RUNE',
  GAIA: 'ATOM',
  TRON: 'TRX',
  SOL: 'SOL',
  XRP: 'XRP'
}

type Row = Record<string, unknown>

type Coin = { asset?: string; amount?: string }

type OutTx = {
  id?: string
  chain?: string
  to?: string
  memo?: string
  asset?: string
  amount?: string
  refund: boolean
}

type Stream = {
  count: number
  quantity: number
  interval: number
  failedReasons: string[]
}

function record(value: unknown): Row | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Row
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function num(value: unknown): number | undefined {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(n) ? n : undefined
}

function flag(value: unknown): boolean {
  return value === true || value === 'true'
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function same(a?: string, b?: string): boolean {
  if (!a || !b) return false
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

function realId(id?: string): string | undefined {
  if (!id) return undefined
  const bare = id.replace(/^0x/i, '')
  if (!bare || /^0+$/.test(bare)) return undefined
  return id
}

function big(value?: string): bigint | null {
  if (!value || !/^\d+$/.test(value)) return null
  try {
    return BigInt(value)
  } catch {
    return null
  }
}

function humanToBase(amount?: string): string | undefined {
  if (!amount) return undefined
  const text = amount.trim()
  if (!/^\d+(\.\d{1,8})?$/.test(text)) return undefined
  const [whole, frac = ''] = text.split('.')
  const digits = `${whole}${(frac + '00000000').slice(0, 8)}`.replace(/^0+/, '') || '0'
  return digits
}

function poolKey(asset: string): string {
  return asset.trim().toUpperCase().replace(/~/g, '.').replace(/\//g, '.')
}

function chainOfAsset(asset?: string): string | undefined {
  if (!asset) return undefined
  const parsed = parseAsset(asset)
  return parsed?.chain
}

function isGasAsset(asset: string | undefined, chain: string | undefined): boolean {
  if (!asset || !chain) return false
  const parsed = parseAsset(asset)
  if (!parsed) return false
  const gas = GAS[chain.toUpperCase()]
  return Boolean(gas) && parsed.ticker === gas && parsed.chain === chain.toUpperCase()
}

function isToken(asset: string | undefined, chain: string | undefined): boolean {
  if (!asset || !chain || !EVM.has(chain.toUpperCase())) return false
  if (asset.includes('-0x') || asset.includes('-0X')) return true
  return !isGasAsset(asset, chain) && Boolean(parseAsset(asset)?.ticker)
}

export type MemoRead = { kind: 'empty' } | { kind: 'other' } | { kind: 'invalid' } | { kind: 'ok'; asset: string; dest: string }

// Swap memos are `=:ASSET:DEST`, `SWAP:ASSET:DEST`, or `s:ASSET:DEST`.
// `b` and `e` are real chain shorthands, so a one-letter asset is accepted.
// Other memo types (add, withdraw, trade account) are `other`: they are real
// THORChain memos, and a stuck outbound on one of them is not a bad swap memo.
export function inspectMemo(raw?: string): MemoRead {
  const memo = raw?.trim() ?? ''
  if (!memo) return { kind: 'empty' }
  const parts = memo.split(':')
  const head = (parts[0] ?? '').trim().toLowerCase()
  if (head !== '=' && head !== 's' && head !== 'swap') return { kind: 'other' }
  const asset = (parts[1] ?? '').trim()
  const dest = (parts[2] ?? '').trim()
  if (!asset || !dest) return { kind: 'invalid' }
  if (memo.length > 250) return { kind: 'invalid' }
  const limit = (parts[3] ?? '').trim().split('/')[0]
  if (limit && !/^\d+$/.test(limit)) return { kind: 'invalid' }
  return { kind: 'ok', asset, dest }
}

function priceLimit(reason?: string): boolean {
  if (!reason) return false
  const text = reason.toLowerCase()
  return text.includes('price limit') || text.includes('emit asset') || text.includes('trade target') || text.includes('swap target')
}

function feeReason(reason?: string): boolean {
  if (!reason) return false
  const text = reason.toLowerCase()
  return text.includes('not enough') || text.includes('insufficient') || text.includes('pay for fee') || text.includes('outbound fee')
}

function dustReason(reason?: string): boolean {
  return Boolean(reason && reason.toLowerCase().includes('dust'))
}

function memoReason(reason?: string): boolean {
  if (!reason) return false
  const text = reason.toLowerCase()
  return text.includes('memo') || text.includes('invalid address') || text.includes('destination address')
}

function memoMissingReason(reason?: string): boolean {
  if (!memoReason(reason) || !reason) return false
  const text = reason.toLowerCase()
  return text.includes('empty') || text.includes('missing') || text.includes('no memo')
}

function unsupportedReason(reason?: string): boolean {
  if (!reason) return false
  const text = reason.toLowerCase()
  if (text.includes('unsupported') || text.includes('not supported') || text.includes('unknown asset') || text.includes('invalid asset')) return true
  if (text.includes("pool doesn't exist") || text.includes('pool does not exist') || text.includes('no pool')) return true
  return false
}

function routerReason(reason?: string): boolean {
  if (!reason) return false
  const text = reason.toLowerCase()
  return text.includes('router') || text.includes('expir')
}

function mimirOn(mimir: Row, key: string, height?: number): boolean {
  const value = num(mimir[key]) ?? 0
  if (value <= 0) return false
  if (!height || height <= 0) return true
  return value < height
}

function nodePause(mimir: Row, height?: number): boolean {
  const value = num(mimir.NODEPAUSECHAINGLOBAL) ?? 0
  if (value <= 0 || !height) return false
  return value > height
}

function readCoin(value: unknown): Coin | undefined {
  const row = record(value)
  if (!row) return undefined
  return { asset: str(row.asset), amount: str(row.amount) }
}

function readOut(value: unknown, refundMemo: boolean): OutTx | null {
  const row = record(value)
  if (!row) return null
  const coin = readCoin(list(row.coins)[0]) ?? readCoin(row.coin)
  const memo = str(row.memo)
  const refund = flag(row.refund) || refundMemo || Boolean(memo && memo.toUpperCase().startsWith('REFUND'))
  return {
    id: str(row.id) ?? str(row.txID),
    chain: str(row.chain),
    to: str(row.to_address) ?? str(row.address),
    memo,
    asset: coin?.asset,
    amount: coin?.amount,
    refund
  }
}

function actionsOf(body: unknown): Row[] {
  const row = record(body)
  const raw = row ? list(row.actions) : list(body)
  return raw.map(record).filter((item): item is Row => Boolean(item))
}

function pickAction(actions: Row[]): Row | undefined {
  return actions.find(action => str(action.type) === 'refund') ?? actions.find(action => str(action.type) === 'swap') ?? actions[0]
}

function streamOf(body: unknown, hash?: string): Stream | undefined {
  const rows = Array.isArray(body) ? body : body && typeof body === 'object' ? [body] : []
  for (const value of rows) {
    const row = record(value)
    if (!row) continue
    const id = str(row.tx_id) ?? str(row.txID)
    if (hash && id && id.toLowerCase() !== hash.toLowerCase()) continue
    const quantity = num(row.quantity)
    const count = num(row.count)
    if (quantity === undefined || count === undefined) continue
    const reasons = list(row.failed_swap_reasons).map(str).filter((item): item is string => Boolean(item))
    return { count, quantity, interval: num(row.interval) ?? 0, failedReasons: reasons }
  }
  return undefined
}

function queueHas(body: unknown, hash?: string): boolean {
  if (!hash) return false
  const want = hash.toLowerCase()
  return list(body).some(value => {
    const row = record(value)
    const id = str(row?.in_hash) ?? str(row?.tx_id)
    return Boolean(id && id.toLowerCase() === want)
  })
}

type InboundRow = {
  chain: string
  address?: string
  router?: string
  halted: boolean
  dust?: string
  outboundFee?: string
}

function inboundRows(body: unknown): InboundRow[] {
  return list(body)
    .map(record)
    .filter((row): row is Row => Boolean(row))
    .map(row => ({
      chain: (str(row.chain) ?? '').toUpperCase(),
      address: str(row.address),
      router: str(row.router),
      halted: flag(row.halted) || flag(row.chain_trading_paused) || flag(row.global_trading_paused),
      dust: str(row.dust_threshold),
      outboundFee: str(row.outbound_fee)
    }))
    .filter(row => row.chain)
}

type VaultHit = { state: 'active' | 'inactive'; chain?: string; address: string; router?: string }

function vaultHits(body: unknown): VaultHit[] {
  const hits: VaultHit[] = []
  for (const value of list(body)) {
    const row = record(value)
    if (!row) continue
    const status = str(row.status)
    const state = status === 'InactiveVault' ? 'inactive' : status === 'ActiveVault' || status === 'RetiringVault' ? 'active' : null
    if (!state) continue
    const routers = list(row.routers)
      .map(record)
      .filter((item): item is Row => Boolean(item))
    for (const address of list(row.addresses)) {
      const item = record(address)
      const addr = str(item?.address)
      if (!addr) continue
      const chain = str(item?.chain)?.toUpperCase()
      const router = str(routers.find(entry => str(entry.chain)?.toUpperCase() === chain)?.router)
      hits.push({ state, chain, address: addr, router })
    }
  }
  return hits
}

type Pool = { key: string; available: boolean }

function poolsOf(body: unknown): Pool[] {
  return list(body)
    .map(record)
    .filter((row): row is Row => Boolean(row && str(row.asset)))
    .map(row => ({ key: poolKey(str(row.asset) as string), available: str(row.status) === 'Available' }))
}

function chainHalted(chain: string | undefined, inbound: InboundRow[], mimir: Row, height?: number): boolean {
  if (!chain) return false
  const upper = chain.toUpperCase()
  const row = inbound.find(item => item.chain === upper)
  if (row?.halted) return true
  if (nodePause(mimir, height)) return true
  return (
    mimirOn(mimir, 'HALTTRADING', height) ||
    mimirOn(mimir, 'HALTCHAINGLOBAL', height) ||
    mimirOn(mimir, `HALT${upper}TRADING`, height) ||
    mimirOn(mimir, `HALT${upper}CHAIN`, height) ||
    mimirOn(mimir, `SOLVENCYHALT${upper}CHAIN`, height)
  )
}

function signingPaused(chain: string | undefined, mimir: Row, height?: number): boolean {
  if (!chain) return false
  const upper = chain.toUpperCase()
  return mimirOn(mimir, 'HALTSIGNING', height) || mimirOn(mimir, `HALTSIGNING${upper}`, height)
}

function addressLink(chain: string | undefined, address: string | undefined, label: string): EvidenceLink | undefined {
  if (!chain || !address) return undefined
  const bases: Record<string, string> = {
    BTC: 'https://blockchair.com/bitcoin/address/',
    LTC: 'https://blockchair.com/litecoin/address/',
    BCH: 'https://blockchair.com/bitcoin-cash/address/',
    DOGE: 'https://blockchair.com/dogecoin/address/',
    DASH: 'https://blockchair.com/dash/address/',
    ZEC: 'https://blockchair.com/zcash/address/',
    ETH: 'https://etherscan.io/address/',
    BSC: 'https://bscscan.com/address/',
    AVAX: 'https://snowtrace.io/address/',
    BASE: 'https://basescan.org/address/',
    THOR: 'https://runescan.io/address/',
    GAIA: 'https://www.mintscan.io/cosmos/address/'
  }
  const base = bases[chain.toUpperCase()]
  if (!base) return undefined
  return { label, href: `${base}${address}` }
}

function txLink(chain: string | undefined, hash: string | undefined, label: string): EvidenceLink | undefined {
  const href = explorerTxUrl(chain, hash)
  if (!href || !hash) return undefined
  return { label, href }
}

function push(links: EvidenceLink[], link: EvidenceLink | undefined) {
  if (!link) return
  if (links.some(item => item.href === link.href)) return
  links.push(link)
}

export function diagnoseRescue(bundle: RescueBundle): Diagnosis {
  const hint: RescueHint = bundle.hint ?? {}
  const status = record(bundle.txStatus)
  const tx = record(status?.tx)
  const stages = record(status?.stages) ?? {}
  const observed = Boolean(tx && (str(tx.id) || str(tx.chain) || str(tx.memo) || list(tx.coins).length))
  const actions = actionsOf(bundle.actions)
  const action = pickAction(actions)
  const meta = record(action?.metadata)
  const refundMeta = record(meta?.refund)
  const reason = str(refundMeta?.reason)
  const actionType = str(action?.type)
  const actionStatus = str(action?.status)

  const nodeOuts = list(status?.out_txs)
    .map(item => readOut(item, false))
    .filter((item): item is OutTx => Boolean(item))
  const actionOuts = list(action?.out)
    .map(item => readOut(item, actionType === 'refund'))
    .filter((item): item is OutTx => Boolean(item))
  const outs = nodeOuts.length ? nodeOuts : actionOuts
  const planned = list(status?.planned_out_txs)
    .map(item => readOut(item, false))
    .filter((item): item is OutTx => Boolean(item))

  const refundOut = outs.find(item => item.refund && realId(item.id)) ?? (actionType === 'refund' ? outs.find(item => realId(item.id)) : undefined)
  const paidOut = outs.find(item => !item.refund && realId(item.id))
  const refunding = actionType === 'refund' || Boolean(reason) || planned.some(item => item.refund) || outs.some(item => item.refund)
  const refundSent = Boolean(refundOut && realId(refundOut.id))

  const coin = readCoin(list(tx?.coins)[0]) ?? readCoin(list(record(list(action?.in)[0])?.coins)[0])
  const asset = coin?.asset ?? hint.asset
  const amountBase = coin?.amount ?? humanToBase(hint.amount)
  const memo = str(tx?.memo) ?? str(refundMeta?.memo) ?? (hint.noMemo ? '' : hint.memo)
  const chain = (str(tx?.chain) ?? chainOfAsset(asset) ?? chainOfAsset(hint.asset) ?? '').toUpperCase() || undefined
  const fromAddress = str(tx?.from_address) ?? str(record(list(action?.in)[0])?.address)
  const toAddress = str(tx?.to_address)
  const hash = str(tx?.id) ?? hint.hash

  const outbound = planned.find(item => !item.refund) ?? paidOut
  const outboundChain = (outbound?.chain ?? refundOut?.chain ?? chain)?.toUpperCase()
  const stream = streamOf(bundle.streaming, hash)
  const streamingOpen = Boolean(stream && stream.quantity > 0 && stream.count < stream.quantity)

  const confirm = record(stages.inbound_confirmation_counted)
  const confirmDone = confirm?.completed === true
  const confirmSeconds = num(confirm?.remaining_confirmation_seconds)
  const delay = record(stages.outbound_delay)
  const delayDone = delay ? delay.completed === true : null
  const delaySeconds = num(delay?.remaining_delay_seconds)
  const signed = record(stages.outbound_signed)
  const signedDone = signed ? signed.completed === true : null
  // An outbound stage means the swap already produced a result. A halt on the
  // source chain is not why that outbound is waiting.
  const swapFinal =
    record(stages.swap_finalised)?.completed === true ||
    actionStatus === 'success' ||
    Boolean(delay) ||
    Boolean(signed) ||
    planned.length > 0 ||
    Boolean(paidOut)
  const blocksSince = num(signed?.blocks_since_scheduled)
  const scheduledHeight = num(signed?.scheduled_outbound_height)

  const inbound = inboundRows(bundle.inbound)
  const vaults = vaultHits(bundle.vaults)
  const pools = poolsOf(bundle.pools)
  const mimir = record(bundle.mimir) ?? {}
  const height = num(bundle.height)

  const lookupChain = (outbound && !paidOut ? outbound.chain : chain)?.toUpperCase()
  const signChain = (outboundChain ?? chain)?.toUpperCase()
  const halted = chainHalted(lookupChain, inbound, mimir, height)
  const signing = signingPaused(signChain, mimir, height) || signingPaused(chain, mimir, height)

  const inboundRow = inbound.find(item => item.chain === (chain ?? '').toUpperCase())
  const currentInbound = inboundRow?.address
  const currentRouter = inboundRow?.router
  const dest = toAddress ?? hint.destination
  const vaultHit = dest ? vaults.find(item => same(item.address, dest)) : undefined
  const routerHit = dest ? vaults.find(item => same(item.router, dest)) : undefined
  let vaultState: VaultState = 'unknown'
  if (dest && currentInbound && same(dest, currentInbound)) vaultState = 'current'
  else if (dest && currentRouter && same(dest, currentRouter)) vaultState = 'router'
  else if (vaultHit?.state === 'inactive') vaultState = 'inactive'
  else if (vaultHit?.state === 'active') vaultState = 'active'
  else if (routerHit && currentRouter && !same(dest, currentRouter)) vaultState = 'old_router'
  else if (routerHit) vaultState = 'router'

  const memoRead = inspectMemo(hint.noMemo ? '' : memo)
  const observedMemo = inspectMemo(str(tx?.memo))
  const external = Boolean(chain && chain !== 'THOR')
  const memoMissing = memoMissingReason(reason) || (hint.noMemo && !observed) || (observed && external && observedMemo.kind === 'empty' && !paidOut)
  const memoInvalid =
    memoReason(reason) && !memoMissingReason(reason)
      ? true
      : !observed && hint.memo
        ? memoRead.kind === 'invalid'
        : observed && observedMemo.kind === 'invalid'

  const poolAsset = asset ? poolKey(asset) : undefined
  const pool = poolAsset && poolAsset.includes('.') ? pools.find(item => item.key === poolAsset) : undefined
  const unsupported =
    unsupportedReason(reason) ||
    (Boolean(pools.length && poolAsset && poolAsset.includes('.') && !pool) && !paidOut && !swapFinal) ||
    (Boolean(pool && !pool.available) && !paidOut && !swapFinal)

  const native = isGasAsset(asset, chain)
  const dustBase = native ? inboundRow?.dust : undefined
  const feeBase = native ? inboundRow?.outboundFee : undefined
  const amountBig = big(amountBase)
  const belowDust = dustReason(reason) || Boolean(!observed && amountBig !== null && dustBase && amountBig < (big(dustBase) ?? 0n))
  const belowFee =
    feeReason(reason) || Boolean(!observed && !belowDust && amountBig !== null && feeBase && amountBig < (big(feeBase) ?? 0n))

  let routerProblem: RouterProblem | undefined
  if (hint.evmReverted && chain && EVM.has(chain)) routerProblem = 'reverted'
  else if (routerReason(reason) && reason?.toLowerCase().includes('expir')) routerProblem = 'reverted'
  else if (routerReason(reason)) routerProblem = 'direct_to_vault'
  else if (isToken(asset, chain) && dest && currentInbound && same(dest, currentInbound) && !paidOut && (!observed || observedMemo.kind !== 'ok'))
    routerProblem = 'direct_to_vault'
  else if (!observed && dest && currentRouter && same(dest, currentRouter) && isToken(asset, chain) && memoRead.kind !== 'ok')
    routerProblem = 'plain_to_router'
  else if (!observed && vaultState === 'old_router') routerProblem = 'old_router'

  const inOutbound = queueHas(bundle.outboundQueue, hash)
  const inScheduled = queueHas(bundle.scheduledQueue, hash)
  const outboundPending = !paidOut && !refundSent && (signedDone === false || inOutbound || inScheduled || planned.some(item => !item.refund))
  const delayOpen = delayDone === false && ((delaySeconds ?? 0) > 0 || delay?.completed === false)
  const sourcesDown = bundle.statusUnavailable === true && bundle.actionsUnavailable === true && !observed && actions.length === 0

  const queueRow = record(bundle.queue)
  const queueDepth = num(queueRow?.outbound)

  const parsed = asset ? parseAsset(asset) : undefined
  const evidence: EvidenceLink[] = []
  push(evidence, txLink(chain, hash, 'Inbound transaction'))
  push(evidence, txLink(refundOut?.chain ?? chain, realId(refundOut?.id), 'Refund transaction'))
  push(evidence, txLink(paidOut?.chain ?? outboundChain, realId(paidOut?.id), 'Outbound transaction'))
  push(evidence, addressLink(chain, fromAddress, 'Sending address'))
  push(evidence, addressLink(refundOut?.chain ?? chain, refundOut?.to ?? fromAddress, 'Refund address'))

  const base: Diagnosis = {
    caseId: 'unknown',
    chain,
    outboundChain,
    asset,
    ticker: parsed?.ticker,
    amount: formatBaseAmount(amountBase),
    memo: memo || undefined,
    reason,
    fromAddress,
    refundAddress: refundOut?.to ?? (refunding ? fromAddress : undefined),
    destination: dest,
    currentInbound,
    router: currentRouter,
    hash,
    refundHash: realId(refundOut?.id),
    outboundHash: realId(paidOut?.id),
    streamingCount: stream?.count,
    streamingQuantity: stream?.quantity,
    streamingInterval: stream?.interval,
    failedSwapReasons: stream?.failedReasons ?? [],
    blocksSinceScheduled: blocksSince,
    scheduledHeight,
    queueDepth,
    dust: formatBaseAmount(dustBase),
    outboundFee: formatBaseAmount(feeBase),
    utxo: Boolean(chain && UTXO.has(chain)),
    evm: Boolean(chain && EVM.has(chain)),
    refundPending: refunding && !refundSent,
    routerProblem,
    vaultState,
    sourcesDown,
    sentFromExchange: hint.sentFromExchange === true,
    evidence
  }

  const choose = (caseId: RescueCase, extra?: Partial<Diagnosis>): Diagnosis => ({ ...base, ...extra, caseId })

  if (routerProblem === 'reverted') return choose('router_edge')
  if (vaultState === 'inactive' && !observed && !refunding) return choose('expired_vault')
  if (routerProblem && !observed && !refunding && !paidOut) return choose('router_edge')
  if (belowDust && !observed && !refunding) return choose('below_dust')
  if (belowFee && !observed && !refunding) return choose('below_minimum')
  if (memoMissing && !observed && !refunding) return choose('memo_missing')
  if (memoInvalid && !observed && !refunding) return choose('memo_invalid')
  if (unsupported && !observed && !refunding && !swapFinal) return choose('unsupported_asset')

  if (refunding && signing && !refundSent) return choose('signing_paused')
  if (refunding && hint.sentFromExchange) return choose('cex_refund')
  if (refunding && (priceLimit(reason) || (stream?.failedReasons ?? []).some(priceLimit))) return choose('price_limit_refund')
  if (refunding && memoMissing) return choose('memo_missing')
  if (refunding && (memoInvalid || memoReason(reason))) return choose('memo_invalid')
  if (refunding && unsupported) return choose('unsupported_asset')
  if (refunding && dustReason(reason)) return choose('below_dust')
  if (refunding && feeReason(reason)) return choose('below_minimum')
  if (refunding && routerProblem) return choose('router_edge')
  if (refunding) return choose('refunded')

  if (streamingOpen) {
    const left = (stream?.quantity ?? 0) - (stream?.count ?? 0)
    const interval = stream?.interval ?? 0
    const blockTimeMs = resolveBlockTimeMs({ blockTimeMs: bundle.blockTimeMs, mimir: bundle.mimir })
    const etaSeconds = interval >= 1 && left > 0 ? (left * interval * blockTimeMs) / 1000 : undefined
    return choose('streaming', { etaSeconds, blockTimeMs, etaNote: etaSeconds ? 'streaming' : undefined })
  }

  if (paidOut && !refunding) return choose('complete')

  if (signing && outboundPending) return choose('signing_paused')
  if (halted && !swapFinal) return choose('chain_halted')
  if (delayOpen) return choose('outbound_delayed', { etaSeconds: delaySeconds && delaySeconds > 0 ? delaySeconds : undefined, etaNote: delaySeconds ? 'delay' : undefined })
  if (outboundPending && (swapFinal || inOutbound || inScheduled)) return choose('outbound_queued')
  if (observed && confirm && !confirmDone) {
    return choose('awaiting_confirmations', {
      etaSeconds: confirmSeconds && confirmSeconds > 0 ? confirmSeconds : undefined,
      etaNote: confirmSeconds && confirmSeconds > 0 ? 'confirmations' : undefined
    })
  }
  if (routerProblem && observed && !paidOut) return choose('router_edge')
  if (sourcesDown) return choose('unknown')
  if (!observed && hash) return choose('not_observed')
  if (observed) return choose('in_progress')
  return choose('unknown')
}
