import { USwapNumber } from '@tcswap/core'
import { AppConfig } from '@/config'
import { mergeQuoteResponses, splitQuoteBodies } from '@/lib/affiliate'
import { quoteAddressMismatch } from '@/lib/quote-address'
import { formatBaseAmount } from '@/lib/swap-status-model'
import { upstreamFetch } from '@/lib/upstream'
import { isDeniedAssetId } from '@/lib/denied-assets'
import { quoteFailureMessage } from '@/lib/halted-quote'
import { MAYA_BTC_MEMO_LIMIT, mayaBtcAffiliateFits, memoByteLength, sanitizeMayaQuoteBody } from '@/lib/maya-quote'
import { isXmrAssetId } from '@/lib/xmr'
import { isZanoAssetId } from '@/lib/zano'
import { isValidChainAddress, mayaRejectsTaproot } from '@/lib/nojs/address'
import { findNojsAsset, type NojsAsset } from '@/lib/nojs/assets'

// Same default the swap form stores (INITIAL_SLIPPAGE in src/store/swap-store.ts):
// 1 means 1%. Streaming interval 0 and quantity 0 ask the protocol to choose the split.
const TOLERANCE_PERCENT = 1
const AGGREGATOR = (process.env.USWAP_API_URL || 'https://api.thorchain.org/v1').replace(/\/$/, '')
const PROTOCOL_QUOTE = {
  thor: 'https://gateway.liquify.com/chain/thorchain_api/thorchain/quote/swap',
  maya: 'https://mayanode.mayachain.info/mayachain/quote/swap'
} as const

export type NojsFee = { label: string; amount: string; ticker: string }

export type NojsQuoteView = {
  sell: NojsAsset
  buy: NojsAsset
  sellAmount: string
  expectedAmount: string
  minimumAmount?: string
  fees: NojsFee[]
  priceImpact?: string
  tolerancePercent: string
  highImpact: boolean
  inboundAddress: string
  memo: string
  expiresAt?: number
  provider: string
  providerLabel: string
  estimatedSeconds?: number
  notes?: string
  dust?: string
  involvesLtc: boolean
}

export type QuoteFailure = { ok: false; error: string }
export type QuoteSuccess = { ok: true; quote: NojsQuoteView }
export type QuoteResult = QuoteFailure | QuoteSuccess

type FeeRow = { type?: string; amount?: string; asset?: string }

type RouteLike = {
  sellAsset?: string
  buyAsset?: string
  sellAmount?: string
  expectedBuyAmount?: string
  expectedBuyAmountMaxSlippage?: string
  fees?: FeeRow[]
  inboundAddress?: string
  memo?: string
  destinationAddress?: string
  refundAddress?: string
  expiration?: string | number
  expiresAt?: number
  providers?: string[]
  estimatedTime?: { total?: number }
  meta?: { slippageBps?: number }
  notes?: string
  dust?: string
}

const FEE_LABEL: Record<string, string> = {
  liquidity: 'Liquidity Fee',
  outbound: 'Outbound Fee',
  affiliate: 'Platform Fee',
  service: 'Platform Fee',
  inbound: 'Inbound fee'
}

export function decimalToBase(amount: string, decimals = 8): string | null {
  const trimmed = amount.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const [whole, frac = ''] = trimmed.split('.')
  if (frac.length > decimals) return null
  if (whole.length > 18) return null
  const digits = `${whole}${frac.padEnd(decimals, '0')}`.replace(/^0+/, '') || '0'
  if (digits === '0') return null
  return digits
}

export function quoteRequestBody(input: {
  sell: NojsAsset
  buy: NojsAsset
  sellAmount: string
  destination: string
  refund?: string
}) {
  return {
    sellAsset: input.sell.id,
    buyAsset: input.buy.id,
    sellAmount: input.sellAmount,
    destinationAddress: input.destination,
    ...(input.refund ? { refundAddress: input.refund } : {}),
    slippage: TOLERANCE_PERCENT,
    providers: [...AppConfig.providers],
    streamingInterval: 0,
    streamingQuantity: 0,
    // The destination is already chosen, so this is the firm quote the confirm
    // step requests, not a price preview.
    dry: false
  }
}

function humanBase(amount: string | undefined): string | undefined {
  return formatBaseAmount(amount)
}

function trimHuman(amount: string): string {
  if (!amount.includes('.')) return amount
  return amount.replace(/0+$/, '').replace(/\.$/, '') || '0'
}

function readExpiry(route: RouteLike): number | undefined {
  const raw = route.expiresAt ?? route.expiration
  const n = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(n) || n <= 0) return undefined
  if (n > 1e12) return Math.floor(n / 1000)
  if (n > 1e9) return Math.floor(n)
  return Math.floor(Date.now() / 1000) + Math.floor(n)
}

function providerName(providers: string[] | undefined): string {
  return providers?.[0] || 'THORCHAIN'
}

function providerLabel(provider: string): string {
  const name = provider.toUpperCase()
  const streamed = name.includes('STREAMING')
  if (name.includes('MAYA')) return streamed ? 'Maya Protocol, streamed' : 'Maya Protocol'
  if (name.includes('THOR')) return streamed ? 'THORChain, streamed' : 'THORChain'
  return provider
}

function feeLabel(type: string): string {
  return FEE_LABEL[type] || type
}

function minimumReceived(expected: string, slippageBps: number | undefined, quotedMin?: string): string | undefined {
  if (quotedMin && Number(quotedMin) > 0) return trimHuman(quotedMin)
  if (!Number(expected)) return undefined
  const impact = slippageBps == null ? undefined : new USwapNumber(slippageBps).div(100)
  const tolerance = new USwapNumber(TOLERANCE_PERCENT)
  const residual = impact ? tolerance.sub(impact) : tolerance
  const applied = residual.gt(0) ? residual : new USwapNumber(0)
  return trimHuman(new USwapNumber(expected).mul(new USwapNumber(100).sub(applied)).div(100).toSignificant())
}

function errorRank(message: string): number {
  const lower = message.toLowerCase()
  if (lower.includes('not found')) return 2
  if (lower.includes('trading is halted') || lower.includes('halted')) return 1
  return 0
}

function bestError(messages: string[]): string {
  const cleaned = messages.map(message => message.trim()).filter(Boolean)
  if (!cleaned.length) return 'The quote service did not respond. Try again in a moment.'
  return cleaned.reduce((best, message) => (errorRank(message) < errorRank(best) ? message : best))
}

function readableUpstream(data: unknown, status: number): string {
  if (data && typeof data === 'object') {
    const record = data as { message?: unknown; error?: unknown }
    const message = typeof record.message === 'string' ? record.message : typeof record.error === 'string' ? record.error : ''
    if (message && message.length <= 240 && !message.includes('x-api-key')) return message
  }
  if (status === 401 || status === 403) return 'The quote service refused the request.'
  return 'The quote service did not return a route.'
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

function siteKey(): string | undefined {
  const key = process.env.USWAP_API_KEY?.trim()
  return key || undefined
}

async function aggregatorQuotes(bodies: unknown[]): Promise<{ routes: RouteLike[]; errors: string[] } | 'unavailable'> {
  const key = siteKey()
  if (!key) return 'unavailable'
  const target = new URL(`${AGGREGATOR}/quote`)
  const results = await Promise.all(
    bodies.map(async body => {
      const response = await upstreamFetch(target, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000)
      }).catch(() => null)
      if (!response) return null
      const text = await response.text()
      return { status: response.status, text }
    })
  )
  const reached = results.flatMap(result => (result ? [result] : []))
  if (!reached.length) return 'unavailable'
  if (reached.every(result => result.status === 401 || result.status === 403)) return 'unavailable'
  const merged = mergeQuoteResponses(reached)
  const body = merged.body as { routes?: RouteLike[]; providerErrors?: { message?: string; error?: string }[]; error?: string }
  const errors: string[] = []
  if (typeof body.error === 'string') errors.push(body.error)
  for (const item of body.providerErrors ?? []) {
    if (item.message) errors.push(item.message)
    else if (item.error) errors.push(item.error)
  }
  if (!Array.isArray(body.routes) || body.routes.length === 0) {
    errors.push(quoteFailureMessage(body))
  }
  return { routes: Array.isArray(body.routes) ? body.routes : [], errors }
}

function familyOf(body: Record<string, unknown>): 'thor' | 'maya' | null {
  const providers = body.providers
  if (!Array.isArray(providers) || typeof providers[0] !== 'string') return null
  const name = providers[0].toUpperCase()
  if (name.includes('MAYA')) return 'maya'
  if (name.includes('THOR')) return 'thor'
  return null
}

async function protocolQuote(body: Record<string, unknown>): Promise<{ route?: RouteLike; error?: string }> {
  const family = familyOf(body)
  if (!family) return {}
  const base = decimalToBase(String(body.sellAmount ?? ''))
  const destination = String(body.destinationAddress ?? '')
  if (!base || !destination) return { error: 'The amount could not be quoted.' }

  const url = new URL(PROTOCOL_QUOTE[family])
  url.searchParams.set('from_asset', String(body.sellAsset))
  url.searchParams.set('to_asset', String(body.buyAsset))
  url.searchParams.set('amount', base)
  url.searchParams.set('destination', destination)
  // tolerance_bps is not the form's 1% setting. On the protocol quote it
  // becomes a price limit the simulation refuses when fees are larger than
  // that band, so a quote the main form can still show never comes back.
  // The 1% tolerance is applied to the minimum-received figure instead, the
  // same way the confirm screen derives it, and the memo is the one the quote
  // returned.
  url.searchParams.set('streaming_interval', String(body.streamingInterval ?? 0))
  url.searchParams.set('streaming_quantity', String(body.streamingQuantity ?? 0))
  const affiliate = body.affiliate
  const affiliateFee = body.affiliateFee
  const skipMayaBtcAffiliate =
    family === 'maya' &&
    String(body.sellAsset ?? '').toUpperCase().startsWith('BTC.') &&
    typeof affiliate === 'string' &&
    !mayaBtcAffiliateFits(affiliate, typeof affiliateFee === 'number' ? affiliateFee : undefined, destination)
  if (typeof affiliate === 'string' && affiliate && typeof affiliateFee === 'number' && !skipMayaBtcAffiliate) {
    url.searchParams.set('affiliate', affiliate)
    url.searchParams.set('affiliate_bps', String(affiliateFee))
  }
  const sellChain = String(body.sellAsset ?? '').split('.')[0]?.toUpperCase()
  const mayaUtxo = family === 'maya' && (sellChain === 'BTC' || sellChain === 'LTC' || sellChain === 'BCH' || sellChain === 'DOGE' || sellChain === 'DASH')
  if (typeof body.refundAddress === 'string' && body.refundAddress && !mayaUtxo) url.searchParams.set('refund_address', body.refundAddress)

  const response = await upstreamFetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null)
  if (!response) return { error: 'The quote service did not respond. Try again in a moment.' }
  const data = await readJson(response)
  if (!response.ok || !data || typeof data !== 'object') return { error: readableUpstream(data, response.status) }

  const record = data as {
    expected_amount_out?: string
    inbound_address?: string
    memo?: string
    expiry?: number
    fees?: { asset?: string; affiliate?: string; outbound?: string; liquidity?: string; slippage_bps?: number }
    total_swap_seconds?: number
    notes?: string
    warning?: string
    dust_threshold?: string
    recommended_min_amount_in?: string
  }
  if (!record.inbound_address || !record.memo || !record.expected_amount_out) {
    return { error: readableUpstream(data, response.status) }
  }
  if (
    family === 'maya' &&
    String(body.sellAsset ?? '').toUpperCase().startsWith('BTC.') &&
    memoByteLength(record.memo) > MAYA_BTC_MEMO_LIMIT
  ) {
    return { error: `generated memo too long for source chain: ${record.memo} (${memoByteLength(record.memo)}/${MAYA_BTC_MEMO_LIMIT})` }
  }

  const feeAsset = record.fees?.asset || String(body.buyAsset)
  const fees: FeeRow[] = []
  for (const type of ['outbound', 'liquidity', 'affiliate'] as const) {
    const amount = humanBase(record.fees?.[type])
    if (amount && amount !== '0') fees.push({ type, amount, asset: feeAsset })
  }
  const notes = [record.warning, record.notes].filter((item): item is string => !!item && item.trim().length > 0).join(' ')
  const provider = family === 'maya' ? 'MAYACHAIN' : 'THORCHAIN'
  return {
    route: {
      sellAsset: String(body.sellAsset),
      buyAsset: String(body.buyAsset),
      sellAmount: String(body.sellAmount),
      expectedBuyAmount: humanBase(record.expected_amount_out),
      fees,
      inboundAddress: record.inbound_address,
      memo: record.memo,
      expiresAt: record.expiry,
      providers: [provider],
      estimatedTime: record.total_swap_seconds ? { total: record.total_swap_seconds } : undefined,
      meta: record.fees?.slippage_bps != null ? { slippageBps: record.fees.slippage_bps } : undefined,
      notes: notes || undefined,
      dust: humanBase(record.dust_threshold)
    }
  }
}

async function protocolQuotes(bodies: unknown[]): Promise<{ routes: RouteLike[]; errors: string[] }> {
  const results = await Promise.all(
    bodies.map(body =>
      body && typeof body === 'object' ? protocolQuote(body as Record<string, unknown>) : Promise.resolve<{ route?: RouteLike; error?: string }>({})
    )
  )
  return {
    routes: results.flatMap(result => (result.route ? [result.route] : [])),
    errors: results.flatMap(result => (result.error ? [result.error] : []))
  }
}

function usable(route: RouteLike, destination: string): boolean {
  if (isDeniedAssetId(route.sellAsset) || isDeniedAssetId(route.buyAsset)) return false
  if (isXmrAssetId(route.sellAsset) || isXmrAssetId(route.buyAsset) || isZanoAssetId(route.sellAsset) || isZanoAssetId(route.buyAsset)) return false
  const provider = providerName(route.providers)
  if (provider.toUpperCase().includes('KYCRIP')) return false
  if (
    provider.toUpperCase().includes('MAYA') &&
    String(route.sellAsset ?? '').toUpperCase().startsWith('BTC.') &&
    memoByteLength(route.memo) > MAYA_BTC_MEMO_LIMIT
  ) {
    return false
  }
  return !mayaRejectsTaproot(provider, chainFromId(route.buyAsset), destination)
}

function chainFromId(id: string | undefined) {
  const prefix = id?.split('.')[0]?.toUpperCase()
  return (prefix || 'BTC') as NojsAsset['chain']
}

function viewFromRoute(route: RouteLike, sell: NojsAsset, buy: NojsAsset, destination: string, refund: string): QuoteSuccess | QuoteFailure {
  const inbound = route.inboundAddress?.trim()
  const memo = route.memo?.trim()
  const expected = route.expectedBuyAmount ? trimHuman(String(route.expectedBuyAmount)) : ''
  if (!inbound || !memo || !expected) return { ok: false, error: 'The quote did not include a deposit address and memo. Nothing was sent.' }

  const mismatch = quoteAddressMismatch({
    destinationAddress: route.destinationAddress,
    refundAddress: route.refundAddress,
    memo,
    submittedDestination: destination,
    submittedRefund: refund || undefined
  })
  if (mismatch === 'destination') return { ok: false, error: 'destination' }
  if (mismatch === 'refund') return { ok: false, error: 'refund' }

  const provider = providerName(route.providers)
  if (mayaRejectsTaproot(provider, buy.chain, destination)) return { ok: false, error: 'taproot' }

  const slippageBps = route.meta?.slippageBps
  const impactPercent = slippageBps == null ? undefined : new USwapNumber(slippageBps).div(100)
  const fees = (route.fees ?? [])
    .filter(fee => fee.amount && fee.amount !== '0' && fee.type)
    .map(fee => ({
      label: feeLabel(fee.type || ''),
      amount: trimHuman(fee.amount || ''),
      ticker: fee.asset ? ticker(fee.asset) : buy.ticker
    }))

  return {
    ok: true,
    quote: {
      sell,
      buy,
      sellAmount: trimHuman(String(route.sellAmount || '')),
      expectedAmount: expected,
      minimumAmount: minimumReceived(expected, slippageBps, route.expectedBuyAmountMaxSlippage),
      fees,
      priceImpact: impactPercent ? `${trimHuman(impactPercent.toSignificant())}%` : undefined,
      tolerancePercent: String(TOLERANCE_PERCENT),
      highImpact: !!impactPercent && impactPercent.gt(2),
      inboundAddress: inbound,
      memo,
      expiresAt: readExpiry(route),
      provider,
      providerLabel: providerLabel(provider),
      estimatedSeconds: route.estimatedTime?.total,
      notes: route.notes,
      dust: route.dust && route.dust !== '0' ? route.dust : undefined,
      involvesLtc: sell.ticker === 'LTC' || buy.ticker === 'LTC'
    }
  }
}

function ticker(id: string): string {
  return (id.split('.')[1] ?? id).split('-')[0]?.toUpperCase() || id
}

export async function quoteNojsSwap(input: {
  assets: NojsAsset[]
  fromId: string
  toId: string
  amount: string
  destination: string
  refund: string
}): Promise<QuoteResult> {
  if (isDeniedAssetId(input.fromId) || isDeniedAssetId(input.toId)) {
    return { ok: false, error: 'Choose a listed asset on each side.' }
  }
  if (isXmrAssetId(input.fromId) || isXmrAssetId(input.toId)) {
    return { ok: false, error: 'This page does not swap Monero. The main site Private tab can, through kyc.rip. That is not a THORChain swap.' }
  }
  if (isZanoAssetId(input.fromId) || isZanoAssetId(input.toId)) {
    return { ok: false, error: 'This page does not swap Zano. The main site Private tab can, through kyc.rip. That is not a THORChain swap.' }
  }
  const sell = findNojsAsset(input.assets, input.fromId)
  const buy = findNojsAsset(input.assets, input.toId)
  if (!sell || !buy) return { ok: false, error: 'Choose a listed asset on each side.' }
  if (sell.id.toUpperCase() === buy.id.toUpperCase()) return { ok: false, error: 'Source and Target cannot be the same' }

  const sellAmount = input.amount.trim()
  if (!decimalToBase(sellAmount)) return { ok: false, error: 'Enter an amount greater than zero.' }

  const destination = input.destination.trim()
  const refund = input.refund.trim()
  if (!isValidChainAddress(buy.chain, destination)) {
    return { ok: false, error: `Invalid ${buy.chainLabel} address` }
  }
  if (refund && !isValidChainAddress(sell.chain, refund)) {
    return { ok: false, error: `Invalid ${sell.chainLabel} address` }
  }

  const request = quoteRequestBody({ sell, buy, sellAmount, destination, refund: refund || undefined })
  // usingSiteKey strips any client affiliate and writes the server pair, the
  // same split the aggregator's POST /quote performs for the main swap.
  const bodies = splitQuoteBodies(request, true).map(body => sanitizeMayaQuoteBody(body))
  const aggregated = await aggregatorQuotes(bodies)
  const collected = aggregated === 'unavailable' ? await protocolQuotes(bodies) : aggregated
  const routes = collected.routes.filter(route => usable(route, destination))
  if (!routes.length) {
    const taprootOnly = collected.routes.some(route => mayaRejectsTaproot(providerName(route.providers), buy.chain, destination))
    if (taprootOnly) return { ok: false, error: 'taproot' }
    return { ok: false, error: bestError(collected.errors) }
  }

  routes.sort((a, b) => Number(b.expectedBuyAmount) - Number(a.expectedBuyAmount))
  const chosen = routes[0]
  if (!chosen) return { ok: false, error: bestError(collected.errors) }
  const viewed = viewFromRoute(chosen, sell, buy, destination, refund)
  if (!viewed.ok) return viewed
  viewed.quote.involvesLtc = sell.ticker === 'LTC' || buy.ticker === 'LTC'
  return viewed
}
