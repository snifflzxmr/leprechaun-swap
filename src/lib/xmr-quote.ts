import { affiliateForFamily } from '@/lib/affiliate'
import { isValidMoneroAddress } from '@/lib/monero-address'
import { thorMemoRefund } from '@/lib/quote-address'
import { formatBaseAmount } from '@/lib/swap-status-model'
import { amountToThorBase, isXmrAssetId, quoteNeedsXmrPath } from '@/lib/xmr'

// Public THORNode quote. The same gateway the rest of the server uses.
export const THOR_QUOTE_URL = 'https://gateway.liquify.com/chain/thorchain_api/thorchain/quote/swap'

export type XmrQuoteRequest = {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  destination?: string
  refundAddress?: string
  streamingInterval?: number
  streamingQuantity?: number
  /** A firm quote names a destination. A preview does not, and does not require a refund. */
  firm?: boolean
}

export type ThorSwapQuote = {
  expected_amount_out?: string
  inbound_address?: string
  memo?: string
  expiry?: number
  fees?: { asset?: string; affiliate?: string; outbound?: string; liquidity?: string; slippage_bps?: number }
  total_swap_seconds?: number
  inbound_confirmation_blocks?: number
  inbound_confirmation_seconds?: number
  warning?: string
  notes?: string
  error?: string
  message?: string
}

export type XmrRoute = {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  expectedBuyAmount: string
  fees: { type: string; amount: string; asset: string }[]
  inboundAddress?: string
  memo?: string
  destinationAddress?: string
  refundAddress?: string
  expiration?: number
  providers: ['THORCHAIN']
  estimatedTime?: { total: number }
  meta?: { slippageBps: number }
  inboundConfirmationBlocks?: number
  inboundConfirmationSeconds?: number
  notes?: string
}

const FEE_TYPES = ['outbound', 'liquidity', 'affiliate'] as const

function text(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > max) return ''
  return trimmed
}

function whole(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10_000) return value
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return undefined
  const n = Number(value)
  if (n > 10_000) return undefined
  return n
}

/** Accepts the JSON a browser posts. Drops anything that is not a quote field. */
export function parseXmrQuoteBody(body: unknown): XmrQuoteRequest | { error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'The quote request was not understood.' }
  const record = body as Record<string, unknown>
  const sellAsset = text(record.sellAsset, 80)
  const buyAsset = text(record.buyAsset, 120)
  const sellAmount = text(record.sellAmount, 40)
  if (!sellAsset || !buyAsset || !sellAmount) return { error: 'The quote request was not understood.' }
  if (!quoteNeedsXmrPath(sellAsset, buyAsset)) return { error: 'This pair is not available.' }
  const destination = text(record.destinationAddress, 200)
  const refundAddress = text(record.refundAddress, 200)
  return {
    sellAsset,
    buyAsset,
    sellAmount,
    ...(destination ? { destination } : {}),
    ...(refundAddress ? { refundAddress } : {}),
    streamingInterval: whole(record.streamingInterval),
    streamingQuantity: whole(record.streamingQuantity),
    firm: !!destination
  }
}

export function buildXmrQuoteRequest(input: XmrQuoteRequest): { url: URL } | { error: string } {
  if (!quoteNeedsXmrPath(input.sellAsset, input.buyAsset)) return { error: 'This pair is not available.' }
  if (input.sellAsset.toUpperCase() === input.buyAsset.toUpperCase()) return { error: 'Source and target cannot be the same.' }

  const base = amountToThorBase(input.sellAmount)
  if (!base) return { error: 'Enter an amount greater than zero. Amounts use 8 decimal places.' }

  const sellingXmr = isXmrAssetId(input.sellAsset)
  const buyingXmr = isXmrAssetId(input.buyAsset)
  if (input.firm && buyingXmr && input.destination && !isValidMoneroAddress(input.destination)) {
    return { error: 'Invalid Monero address.' }
  }
  if (input.firm && sellingXmr) {
    if (!input.refundAddress) return { error: 'A Monero refund address is required when you send XMR.' }
    if (!isValidMoneroAddress(input.refundAddress)) return { error: 'Invalid Monero refund address.' }
  }
  if (input.refundAddress && sellingXmr && !isValidMoneroAddress(input.refundAddress)) {
    return { error: 'Invalid Monero refund address.' }
  }

  const url = new URL(THOR_QUOTE_URL)
  url.searchParams.set('from_asset', input.sellAsset)
  url.searchParams.set('to_asset', input.buyAsset)
  url.searchParams.set('amount', base)
  if (input.destination) url.searchParams.set('destination', input.destination)
  if (input.refundAddress) url.searchParams.set('refund_address', input.refundAddress)
  url.searchParams.set('streaming_interval', String(input.streamingInterval ?? 0))
  url.searchParams.set('streaming_quantity', String(input.streamingQuantity ?? 0))

  // Same THORChain affiliate pair as every other quote this site signs. Not a separate XMR fee.
  const affiliate = affiliateForFamily('thor')
  if (affiliate) {
    url.searchParams.set('affiliate', affiliate.affiliate)
    url.searchParams.set('affiliate_bps', String(affiliate.affiliateFee))
  }
  return { url }
}

function upstreamMessage(record: ThorSwapQuote): string {
  const message = record.message || record.error || ''
  if (message && message.length <= 240 && !message.toLowerCase().includes('x-api-key')) return message
  return 'The quote service did not return a route.'
}

export function routeFromThorQuote(record: ThorSwapQuote, input: XmrQuoteRequest): { route: XmrRoute } | { error: string } {
  const expected = formatBaseAmount(record.expected_amount_out)
  if (!expected || expected === '0') return { error: upstreamMessage(record) }
  if (input.firm && (!record.inbound_address || !record.memo)) return { error: upstreamMessage(record) }

  const feeAsset = record.fees?.asset || input.buyAsset
  const fees: XmrRoute['fees'] = []
  for (const type of FEE_TYPES) {
    const amount = formatBaseAmount(record.fees?.[type])
    if (amount && amount !== '0') fees.push({ type, amount, asset: feeAsset })
  }

  const notes = [record.warning, record.notes].filter((item): item is string => !!item && item.trim().length > 0).join(' ')
  const memoRefund = thorMemoRefund(record.memo)

  return {
    route: {
      sellAsset: input.sellAsset,
      buyAsset: input.buyAsset,
      sellAmount: input.sellAmount.trim(),
      expectedBuyAmount: expected,
      fees,
      ...(record.inbound_address ? { inboundAddress: record.inbound_address } : {}),
      ...(record.memo ? { memo: record.memo } : {}),
      ...(input.destination ? { destinationAddress: input.destination } : {}),
      ...((memoRefund || input.refundAddress) ? { refundAddress: memoRefund || input.refundAddress } : {}),
      ...(record.expiry ? { expiration: record.expiry } : {}),
      providers: ['THORCHAIN'],
      ...(record.total_swap_seconds ? { estimatedTime: { total: record.total_swap_seconds } } : {}),
      ...(record.fees?.slippage_bps != null ? { meta: { slippageBps: record.fees.slippage_bps } } : {}),
      ...(record.inbound_confirmation_blocks ? { inboundConfirmationBlocks: record.inbound_confirmation_blocks } : {}),
      ...(record.inbound_confirmation_seconds ? { inboundConfirmationSeconds: record.inbound_confirmation_seconds } : {}),
      ...(notes ? { notes } : {})
    }
  }
}
