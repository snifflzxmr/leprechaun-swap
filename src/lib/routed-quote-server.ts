// Server hop quotes for routed swaps. Prefer the aggregator when the site key
// is set so affiliate fields stay on the same path as a direct swap. Fall back
// to THORNode and MayaNode when the aggregator is unavailable, which is also
// how a local checkout without a key can still price RUNE → BTC → CACAO.

import { AppConfig } from '@/config'
import { affiliateForFamily, mergeQuoteResponses, splitQuoteBodies } from '@/lib/affiliate'
import { buildChainStatus, type ChainLive, type InboundRow } from '@/lib/chain-status'
import { isDeniedAssetId } from '@/lib/denied-assets'
import { quoteFailureMessage } from '@/lib/halted-quote'
import { upstreamFetch } from '@/lib/upstream'
import {
  baseFromHuman,
  familyOfProvider,
  humanFromBase,
  protocolDecimals,
  type HopQuote,
  type HopQuoteRequest
} from '@/lib/routed-swap'

const AGGREGATOR = (process.env.USWAP_API_URL || 'https://api.thorchain.org/v1').replace(/\/$/, '')
const PROTOCOL_QUOTE = {
  thor: 'https://gateway.liquify.com/chain/thorchain_api/thorchain/quote/swap',
  maya: 'https://mayanode.mayachain.info/mayachain/quote/swap'
} as const
const THOR_MIMIR = 'https://gateway.liquify.com/chain/thorchain_api/thorchain/mimir'
const MAYA_MIMIR = 'https://mayanode.mayachain.info/mayachain/mimir'
const THOR_INBOUND = 'https://gateway.liquify.com/chain/thorchain_api/thorchain/inbound_addresses'
const MAYA_INBOUND = 'https://mayanode.mayachain.info/mayachain/inbound_addresses'

type AggregatorRoute = {
  sellAsset?: string
  buyAsset?: string
  sellAmount?: string
  expectedBuyAmount?: string
  expectedBuyAmountMaxSlippage?: string
  providers?: string[]
  estimatedTime?: HopQuote['estimatedTime']
  fees?: HopQuote['fees']
  inboundAddress?: string
  memo?: string
  expiration?: string | number
  destinationAddress?: string
  refundAddress?: string
  sourceAddress?: string
  meta?: { slippageBps?: number }
}

function siteKey(): string | undefined {
  const key = process.env.USWAP_API_KEY?.trim()
  return key || undefined
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

function asRows(value: unknown): InboundRow[] {
  return Array.isArray(value) ? (value as InboundRow[]) : []
}

function asMimir(value: unknown): Record<string, number | undefined> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return value as Record<string, number | undefined>
}

export async function loadRoutedChainStatus(): Promise<ChainLive[]> {
  const [thorMimir, mayaMimir, thorInbound, mayaInbound] = await Promise.all([
    upstreamFetch(THOR_MIMIR, { signal: AbortSignal.timeout(12_000) }).then(readJson).catch(() => ({})),
    upstreamFetch(MAYA_MIMIR, { signal: AbortSignal.timeout(12_000) }).then(readJson).catch(() => ({})),
    upstreamFetch(THOR_INBOUND, { signal: AbortSignal.timeout(12_000) }).then(readJson).catch(() => []),
    upstreamFetch(MAYA_INBOUND, { signal: AbortSignal.timeout(12_000) }).then(readJson).catch(() => [])
  ])
  return buildChainStatus({
    thorMimir: asMimir(thorMimir),
    mayaMimir: asMimir(mayaMimir),
    thorInbound: asRows(thorInbound),
    mayaInbound: asRows(mayaInbound)
  })
}

function hopFromAggregator(route: AggregatorRoute, request: HopQuoteRequest): HopQuote | undefined {
  if (!route.expectedBuyAmount || !route.sellAsset || !route.buyAsset) return undefined
  if (isDeniedAssetId(route.sellAsset) || isDeniedAssetId(route.buyAsset)) return undefined
  return {
    sellAsset: request.sellAsset,
    buyAsset: request.buyAsset,
    sellAmount: route.sellAmount || request.sellAmount,
    expectedBuyAmount: route.expectedBuyAmount,
    expectedBuyAmountMaxSlippage: route.expectedBuyAmountMaxSlippage,
    providers: Array.isArray(route.providers) && route.providers.length > 0 ? route.providers : request.providers ?? [...AppConfig.providers],
    estimatedTime: route.estimatedTime,
    fees: route.fees,
    inboundAddress: route.inboundAddress,
    memo: route.memo,
    expiration: route.expiration,
    destinationAddress: route.destinationAddress,
    refundAddress: route.refundAddress,
    sourceAddress: route.sourceAddress,
    meta: route.meta
  }
}

async function aggregatorHop(request: HopQuoteRequest): Promise<HopQuote | undefined> {
  const key = siteKey()
  if (!key) return undefined
  const body = {
    sellAsset: request.sellAsset,
    buyAsset: request.buyAsset,
    sellAmount: request.sellAmount,
    slippage: 1,
    providers: request.providers?.length ? request.providers : [...AppConfig.providers],
    streamingInterval: 0,
    streamingQuantity: 0,
    ...(request.destinationAddress ? { destinationAddress: request.destinationAddress, dry: false } : { dry: true }),
    ...(request.refundAddress ? { refundAddress: request.refundAddress } : {}),
    ...(request.sourceAddress ? { sourceAddress: request.sourceAddress } : {})
  }
  const bodies = splitQuoteBodies(body, true)
  const results = await Promise.all(
    bodies.map(async item => {
      const response = await upstreamFetch(`${AGGREGATOR}/quote`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key },
        body: JSON.stringify(item),
        signal: AbortSignal.timeout(20_000)
      }).catch(() => null)
      if (!response) return null
      return { status: response.status, text: await response.text() }
    })
  )
  const reached = results.flatMap(result => (result ? [result] : []))
  if (reached.length === 0) return undefined
  if (reached.every(result => result.status === 401 || result.status === 403)) return undefined
  const merged = mergeQuoteResponses(reached)
  const payload = merged.body as { routes?: AggregatorRoute[] }
  const routes = Array.isArray(payload.routes) ? payload.routes : []
  const best = routes
    .map(route => hopFromAggregator(route, request))
    .filter((route): route is HopQuote => !!route)
    .sort((a, b) => Number(b.expectedBuyAmount) - Number(a.expectedBuyAmount))[0]
  if (best) return best
  throw new Error(quoteFailureMessage(merged.body))
}

function familiesToTry(request: HopQuoteRequest): Array<'thor' | 'maya'> {
  const named = (request.providers ?? [])
    .map(familyOfProvider)
    .filter((family): family is 'thor' | 'maya' => !!family)
  if (named.length > 0) return [...new Set(named)]
  return ['thor', 'maya']
}

async function protocolHop(request: HopQuoteRequest, family: 'thor' | 'maya'): Promise<HopQuote> {
  const sellDecimals = protocolDecimals(request.sellAsset)
  const buyDecimals = protocolDecimals(request.buyAsset)
  const amount = baseFromHuman(request.sellAmount, sellDecimals)
  if (!amount) throw new Error('The amount could not be quoted.')

  const url = new URL(PROTOCOL_QUOTE[family])
  url.searchParams.set('from_asset', request.sellAsset)
  url.searchParams.set('to_asset', request.buyAsset)
  url.searchParams.set('amount', amount)
  url.searchParams.set('streaming_interval', '0')
  url.searchParams.set('streaming_quantity', '0')
  if (request.destinationAddress) url.searchParams.set('destination', request.destinationAddress)
  // Maya BTC memos are capped at 80 bytes. A refund address plus a MAYA
  // destination overflows that, and Maya refunds a UTXO swap to the sender
  // when the quote omits refund_address.
  const refund = request.refundAddress?.trim()
  const sellChain = request.sellAsset.split('.')[0]?.toUpperCase()
  const utxo = sellChain === 'BTC' || sellChain === 'LTC' || sellChain === 'BCH' || sellChain === 'DOGE'
  if (refund && !(family === 'maya' && utxo)) url.searchParams.set('refund_address', refund)
  const affiliate = affiliateForFamily(family)
  if (affiliate) {
    url.searchParams.set('affiliate', affiliate.affiliate)
    url.searchParams.set('affiliate_bps', String(affiliate.affiliateFee))
  }

  const response = await upstreamFetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null)
  if (!response) throw new Error('The quote service did not respond. Try again in a moment.')
  const data = await readJson(response)
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : undefined
  const errorText =
    (typeof record?.error === 'string' && record.error) ||
    (typeof record?.message === 'string' && record.message) ||
    ''
  if (!response.ok || errorText) {
    const min = typeof record?.recommended_min_amount_in === 'string' ? record.recommended_min_amount_in : undefined
    throw new Error(min ? `${errorText || 'amount less than min swap amount'} (recommended_min_amount_in: ${min})` : errorText || 'This route could not be quoted.')
  }
  const expectedRaw = typeof record?.expected_amount_out === 'string' ? record.expected_amount_out : undefined
  const expected = expectedRaw ? humanFromBase(expectedRaw, buyDecimals) : undefined
  if (!expected) throw new Error('This route could not be quoted.')

  const feesRecord = record?.fees && typeof record.fees === 'object' ? (record.fees as Record<string, unknown>) : undefined
  const feeAsset = typeof feesRecord?.asset === 'string' ? feesRecord.asset : request.buyAsset
  const feeDecimals = protocolDecimals(feeAsset)
  const fees: HopQuote['fees'] = []
  for (const type of ['outbound', 'liquidity', 'affiliate'] as const) {
    const raw = typeof feesRecord?.[type] === 'string' ? feesRecord[type] : undefined
    const amountHuman = raw ? humanFromBase(raw, feeDecimals) : undefined
    if (amountHuman && amountHuman !== '0') fees.push({ type, amount: amountHuman, asset: feeAsset })
  }

  const minRaw = typeof record?.recommended_min_amount_in === 'string' ? record.recommended_min_amount_in : undefined
  const dustRaw = typeof record?.dust_threshold === 'string' ? record.dust_threshold : undefined
  const seconds = typeof record?.total_swap_seconds === 'number' ? record.total_swap_seconds : undefined

  return {
    sellAsset: request.sellAsset,
    buyAsset: request.buyAsset,
    sellAmount: request.sellAmount,
    expectedBuyAmount: expected,
    providers: [family === 'maya' ? 'MAYACHAIN' : 'THORCHAIN'],
    estimatedTime: seconds ? { total: seconds } : undefined,
    fees,
    inboundAddress: typeof record?.inbound_address === 'string' ? record.inbound_address : undefined,
    memo: typeof record?.memo === 'string' ? record.memo : undefined,
    expiration: typeof record?.expiry === 'number' ? record.expiry : undefined,
    destinationAddress: request.destinationAddress,
    refundAddress: request.refundAddress,
    sourceAddress: request.sourceAddress,
    meta: typeof feesRecord?.slippage_bps === 'number' ? { slippageBps: feesRecord.slippage_bps } : undefined,
    recommendedMinAmountIn: minRaw ? humanFromBase(minRaw, sellDecimals) : undefined,
    dustThreshold: dustRaw ? humanFromBase(dustRaw, sellDecimals) : undefined
  }
}

export async function quoteRoutedHop(request: HopQuoteRequest): Promise<HopQuote> {
  if (isDeniedAssetId(request.sellAsset) || isDeniedAssetId(request.buyAsset)) {
    throw new Error('This pair is not available.')
  }
  try {
    const aggregated = await aggregatorHop(request)
    if (aggregated) return aggregated
  } catch (error) {
    // A halt or empty aggregator route still falls through to the protocol
    // quote, which is the source of truth for whether that hop is open.
    if (error instanceof Error && error.message === 'This pair is not available.') throw error
  }

  const errors: string[] = []
  const quotes: HopQuote[] = []
  for (const family of familiesToTry(request)) {
    try {
      quotes.push(await protocolHop(request, family))
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'This route could not be quoted.')
    }
  }
  if (quotes.length === 0) throw new Error(errors[0] || 'This route could not be quoted.')
  quotes.sort((a, b) => Number(b.expectedBuyAmount) - Number(a.expectedBuyAmount))
  return quotes[0]
}
