// Maya Protocol BTC inbound swaps write the memo into an 80-byte OP_RETURN.
// The aggregator builds `=:c:<dest>:<limit>/1/0:<affiliate>:5`, and a Maya
// address affiliate alone pushes that past the limit. Direct MayaNode quotes
// with a short memo (`=:c:<maya1>`) stay inside 80 bytes. ADA is live on Maya
// but missing from the aggregator token list, so those quotes also fall back
// here.

import { affiliateForFamily } from '@/lib/affiliate'
import { isDeniedAssetId } from '@/lib/denied-assets'
import { upstreamFetch } from '@/lib/upstream'

export const MAYA_BTC_MEMO_LIMIT = 80
export const MAYA_QUOTE_URL = 'https://mayanode.mayachain.info/mayachain/quote/swap'

const MAYA_UTXO = new Set(['BTC', 'LTC', 'BCH', 'DOGE', 'DASH'])

export type MayaQuoteRoute = {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  expectedBuyAmount: string
  expectedBuyAmountMaxSlippage?: string
  providers: string[]
  estimatedTime?: { total?: number }
  fees?: { type?: string; amount?: string; asset?: string }[]
  inboundAddress?: string
  memo?: string
  expiration?: string | number
  destinationAddress?: string
  refundAddress?: string
  sourceAddress?: string
  meta?: { slippageBps?: number }
  recommendedMinAmountIn?: string
  dustThreshold?: string
}

export function chainOfAsset(assetId: string | undefined): string {
  return (assetId ?? '').split('.')[0]?.trim().toUpperCase() ?? ''
}

export function isMayaBtcInbound(sellAsset: string | undefined, providers?: readonly string[]): boolean {
  if (chainOfAsset(sellAsset) !== 'BTC') return false
  if (!providers?.length) return true
  return providers.some(provider => provider.toUpperCase().includes('MAYA'))
}

export function isMayaUtxoInbound(sellAsset: string | undefined): boolean {
  return MAYA_UTXO.has(chainOfAsset(sellAsset))
}

export function memoByteLength(memo: string | undefined): number {
  if (!memo) return 0
  return Buffer.byteLength(memo, 'utf8')
}

export function mayaMemoTooLong(message: string | undefined): boolean {
  return !!message && message.toLowerCase().includes('memo too long')
}

// A Maya-address affiliate plus a destination overflows the 80-byte BTC
// OP_RETURN. A short MAYAName such as `lps` still fits, including the
// aggregator's `:limit/1/0:name:bps` suffix.
export function mayaBtcAffiliateFits(affiliate: string | undefined, affiliateFee?: number, destination?: string): boolean {
  if (!affiliate) return false
  const name = affiliate.trim()
  if (!name || name.length > 12 || name.includes(':') || /\s/.test(name)) return false
  const lower = name.toLowerCase()
  if (lower.startsWith('maya1') || lower.startsWith('thor1') || lower.startsWith('0x')) return false
  // A dry quote has no destination yet. ETH.ETH plus a 42-character address is
  // the longer common BTC memo, so a missing destination is checked against that.
  const dest = destination?.trim() || '0x52908400098527886E0F7030069857D2E4169EE7'
  const asset = dest.toLowerCase().startsWith('0x') ? 'ETH.ETH' : dest.toLowerCase().startsWith('bc1') ? 'b' : 'c'
  const fee = Number.isInteger(affiliateFee) && affiliateFee! >= 0 ? String(affiliateFee) : '1000'
  const memo = `=:${asset}:${dest}:99999999999999/1/0:${name}:${fee}`
  return memoByteLength(memo) <= MAYA_BTC_MEMO_LIMIT
}

export function mayaTokenMissing(message: string | undefined): boolean {
  if (!message) return false
  const lower = message.toLowerCase()
  return lower.includes('token with identifier') && lower.includes('not found')
}

export function needsMayaDirectQuote(input: {
  sellAsset?: string
  buyAsset?: string
  providers?: readonly string[]
  memo?: string
  error?: string
}): boolean {
  const sell = input.sellAsset ?? ''
  const buy = input.buyAsset ?? ''
  if (isDeniedAssetId(sell) || isDeniedAssetId(buy)) return false
  const ada = sell.toUpperCase().startsWith('ADA.') || buy.toUpperCase().startsWith('ADA.')
  if (ada) return true
  if (!isMayaBtcInbound(sell, input.providers) && chainOfAsset(sell) !== 'BTC') return false
  if (mayaMemoTooLong(input.error) || mayaTokenMissing(input.error)) return true
  if (input.memo && memoByteLength(input.memo) > MAYA_BTC_MEMO_LIMIT) return true
  return isMayaBtcInbound(sell, input.providers)
}

export function sanitizeMayaQuoteBody(body: unknown): unknown {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body
  const record = { ...(body as Record<string, unknown>) }
  const sell = typeof record.sellAsset === 'string' ? record.sellAsset : ''
  const providers = Array.isArray(record.providers) ? record.providers.filter((item): item is string => typeof item === 'string') : []
  const mayaOnly = providers.length > 0 && providers.every(provider => provider.toUpperCase().includes('MAYA'))
  if (!mayaOnly && providers.length > 0) return record
  if (isMayaUtxoInbound(sell)) {
    delete record.refundAddress
  }
  if (isMayaBtcInbound(sell, providers.length ? providers : ['MAYACHAIN'])) {
    const affiliate = typeof record.affiliate === 'string' ? record.affiliate : ''
    const fee = typeof record.affiliateFee === 'number' ? record.affiliateFee : undefined
    const destination = typeof record.destinationAddress === 'string' ? record.destinationAddress : undefined
    if (affiliate && !mayaBtcAffiliateFits(affiliate, fee, destination)) {
      delete record.affiliate
      delete record.affiliateFee
    }
    record.streamingInterval = 0
    record.streamingQuantity = 0
  }
  return record
}

function humanFromBase(amount: string, decimals: number): string | undefined {
  if (!/^-?\d+$/.test(amount)) return undefined
  const digits = amount.replace(/^0+/, '') || '0'
  const padded = digits.padStart(decimals + 1, '0')
  const whole = padded.slice(0, -decimals).replace(/^0+/, '') || '0'
  const frac = padded.slice(-decimals).replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : whole
}

function baseFromHuman(amount: string, decimals: number): string | undefined {
  const trimmed = amount.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return undefined
  const [whole, frac = ''] = trimmed.split('.')
  if (frac.length > decimals) return undefined
  return `${whole}${frac.padEnd(decimals, '0')}`.replace(/^0+/, '') || '0'
}

function protocolDecimals(assetId: string): number {
  return assetId.trim().toUpperCase() === 'MAYA.CACAO' ? 10 : 8
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

export async function quoteMayaDirect(input: {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  destinationAddress?: string
  refundAddress?: string
  sourceAddress?: string
}): Promise<MayaQuoteRoute> {
  if (isDeniedAssetId(input.sellAsset) || isDeniedAssetId(input.buyAsset)) {
    throw new Error('This pair is not available.')
  }
  const amount = baseFromHuman(input.sellAmount, protocolDecimals(input.sellAsset))
  if (!amount) throw new Error('The amount could not be quoted.')

  const url = new URL(MAYA_QUOTE_URL)
  url.searchParams.set('from_asset', input.sellAsset)
  url.searchParams.set('to_asset', input.buyAsset)
  url.searchParams.set('amount', amount)
  url.searchParams.set('streaming_interval', '0')
  url.searchParams.set('streaming_quantity', '0')
  if (input.destinationAddress) url.searchParams.set('destination', input.destinationAddress)
  // Maya refunds a UTXO swap to the sender when the quote omits refund_address.
  // A refund address plus a MAYA destination overflows the 80-byte BTC memo.
  const refund = input.refundAddress?.trim()
  if (refund && !isMayaUtxoInbound(input.sellAsset)) url.searchParams.set('refund_address', refund)

  // A Maya-address affiliate plus a destination overflows BTC OP_RETURN.
  // Keep the fee only when the resulting memo still fits, which a short
  // MAYAName such as `lps` can. Address affiliates are skipped for BTC inbound.
  const affiliate = affiliateForFamily('maya')
  const affiliateFits =
    !!affiliate && (!isMayaBtcInbound(input.sellAsset) || mayaBtcAffiliateFits(affiliate.affiliate, affiliate.affiliateFee, input.destinationAddress))
  if (affiliate && affiliateFits) {
    url.searchParams.set('affiliate', affiliate.affiliate)
    url.searchParams.set('affiliate_bps', String(affiliate.affiliateFee))
  }

  const quoteOnce = async (quoteUrl: URL) => {
    const response = await upstreamFetch(quoteUrl, { signal: AbortSignal.timeout(20_000) }).catch(() => null)
    if (!response) throw new Error('The quote service did not respond. Try again in a moment.')
    const data = await readJson(response)
    const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : undefined
    const errorText =
      (typeof record?.error === 'string' && record.error) || (typeof record?.message === 'string' && record.message) || ''
    if (!response.ok || errorText) {
      throw new Error(errorText || 'This route could not be quoted.')
    }
    return record
  }

  let record = await quoteOnce(url)
  let memo = typeof record?.memo === 'string' ? record.memo : undefined
  if (memo && isMayaBtcInbound(input.sellAsset) && memoByteLength(memo) > MAYA_BTC_MEMO_LIMIT && url.searchParams.has('affiliate')) {
    url.searchParams.delete('affiliate')
    url.searchParams.delete('affiliate_bps')
    record = await quoteOnce(url)
    memo = typeof record?.memo === 'string' ? record.memo : undefined
  }

  const expectedRaw = typeof record?.expected_amount_out === 'string' ? record.expected_amount_out : undefined
  const expected = expectedRaw ? humanFromBase(expectedRaw, protocolDecimals(input.buyAsset)) : undefined
  if (!expected) throw new Error('This route could not be quoted.')

  if (memo && isMayaBtcInbound(input.sellAsset) && memoByteLength(memo) > MAYA_BTC_MEMO_LIMIT) {
    throw new Error(`generated memo too long for source chain: ${memo} (${memoByteLength(memo)}/${MAYA_BTC_MEMO_LIMIT})`)
  }

  const feesRecord = record?.fees && typeof record.fees === 'object' ? (record.fees as Record<string, unknown>) : undefined
  const feeAsset = typeof feesRecord?.asset === 'string' ? feesRecord.asset : input.buyAsset
  const feeDecimals = protocolDecimals(feeAsset)
  const fees: MayaQuoteRoute['fees'] = []
  for (const type of ['outbound', 'liquidity', 'affiliate'] as const) {
    const raw = typeof feesRecord?.[type] === 'string' ? feesRecord[type] : undefined
    const amountHuman = raw ? humanFromBase(raw, feeDecimals) : undefined
    if (amountHuman && amountHuman !== '0') fees.push({ type, amount: amountHuman, asset: feeAsset })
  }

  const minRaw = typeof record?.recommended_min_amount_in === 'string' ? record.recommended_min_amount_in : undefined
  const dustRaw = typeof record?.dust_threshold === 'string' ? record.dust_threshold : undefined
  const seconds = typeof record?.total_swap_seconds === 'number' ? record.total_swap_seconds : undefined

  return {
    sellAsset: input.sellAsset,
    buyAsset: input.buyAsset,
    sellAmount: input.sellAmount,
    expectedBuyAmount: expected,
    providers: ['MAYACHAIN'],
    estimatedTime: seconds ? { total: seconds } : undefined,
    fees,
    inboundAddress: typeof record?.inbound_address === 'string' ? record.inbound_address : undefined,
    memo,
    expiration: typeof record?.expiry === 'number' ? record.expiry : undefined,
    destinationAddress: input.destinationAddress,
    refundAddress: isMayaUtxoInbound(input.sellAsset) ? undefined : input.refundAddress,
    sourceAddress: input.sourceAddress,
    meta: typeof feesRecord?.slippage_bps === 'number' ? { slippageBps: feesRecord.slippage_bps } : undefined,
    recommendedMinAmountIn: minRaw ? humanFromBase(minRaw, protocolDecimals(input.sellAsset)) : undefined,
    dustThreshold: dustRaw ? humanFromBase(dustRaw, protocolDecimals(input.sellAsset)) : undefined
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  return value as Record<string, unknown>
}

function routeMemo(route: unknown): string | undefined {
  const record = asRecord(route)
  return typeof record?.memo === 'string' ? record.memo : undefined
}

function routeProviders(route: unknown): string[] {
  const record = asRecord(route)
  return Array.isArray(record?.providers) ? record.providers.filter((item): item is string => typeof item === 'string') : []
}

function errorText(entry: unknown): string {
  if (typeof entry === 'string') return entry
  const record = asRecord(entry)
  if (!record) return ''
  if (typeof record.message === 'string') return record.message
  if (typeof record.error === 'string') return record.error
  return ''
}

export async function repairMayaQuoteBody(
  request: unknown,
  body: unknown
): Promise<unknown> {
  const req = asRecord(request)
  const payload = asRecord(body)
  if (!req || !payload) return body

  const sellAsset = typeof req.sellAsset === 'string' ? req.sellAsset : ''
  const buyAsset = typeof req.buyAsset === 'string' ? req.buyAsset : ''
  const sellAmount = typeof req.sellAmount === 'string' ? req.sellAmount : ''
  if (!sellAsset || !buyAsset || !sellAmount) return body
  if (isDeniedAssetId(sellAsset) || isDeniedAssetId(buyAsset)) return body

  const providers = Array.isArray(req.providers) ? req.providers.filter((item): item is string => typeof item === 'string') : []
  const routes = Array.isArray(payload.routes) ? payload.routes : []
  const errors = Array.isArray(payload.providerErrors) ? payload.providerErrors : []
  const mayaErrors = errors.map(errorText).filter(Boolean)
  const mayaRoute = routes.find(route => routeProviders(route).some(provider => provider.toUpperCase().includes('MAYA')))
  const adaPair = sellAsset.toUpperCase().startsWith('ADA.') || buyAsset.toUpperCase().startsWith('ADA.')
  const btcMaya = isMayaBtcInbound(sellAsset, providers.length ? providers : ['MAYACHAIN'])
  const memo = routeMemo(mayaRoute)
  const longMemo = !!memo && memoByteLength(memo) > MAYA_BTC_MEMO_LIMIT
  const memoError = mayaErrors.some(mayaMemoTooLong)
  const missingToken = mayaErrors.some(mayaTokenMissing)
  const shouldFallback =
    (btcMaya && (!mayaRoute || longMemo || memoError)) || (adaPair && (!mayaRoute || missingToken))
  if (!shouldFallback) return body

  try {
    const direct = await quoteMayaDirect({
      sellAsset,
      buyAsset,
      sellAmount,
      destinationAddress: typeof req.destinationAddress === 'string' ? req.destinationAddress : undefined,
      refundAddress: typeof req.refundAddress === 'string' ? req.refundAddress : undefined,
      sourceAddress: typeof req.sourceAddress === 'string' ? req.sourceAddress : undefined
    })
    const kept = routes.filter(route => !routeProviders(route).some(provider => provider.toUpperCase().includes('MAYA')))
    const nextErrors = errors.filter(entry => {
      const text = errorText(entry)
      return !mayaMemoTooLong(text) && !mayaTokenMissing(text)
    })
    const next: Record<string, unknown> = { routes: [...kept, direct] }
    if (nextErrors.length > 0) next.providerErrors = nextErrors
    return next
  } catch {
    return body
  }
}

export const MAYA_ADA_TOKEN = {
  chain: 'ADA',
  chainId: 'ADA',
  identifier: 'ADA.ADA',
  ticker: 'ADA',
  decimals: 6,
  name: 'Cardano',
  logoURI: '/networks/ada.svg'
}

export function injectMayaAdaToken(text: string, provider: string | null): string | null {
  if (!provider || !provider.toUpperCase().includes('MAYA')) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(text) as unknown
  } catch {
    return null
  }
  const record = asRecord(parsed)
  const tokens = Array.isArray(parsed) ? parsed : Array.isArray(record?.tokens) ? record.tokens : null
  if (!tokens) return null
  const hasAda = tokens.some(item => {
    const row = asRecord(item)
    const id = typeof row?.identifier === 'string' ? row.identifier : typeof row?.id === 'string' ? row.id : ''
    return id.toUpperCase() === 'ADA.ADA'
  })
  if (hasAda) return null
  const nextTokens = [...tokens, MAYA_ADA_TOKEN]
  if (Array.isArray(parsed)) return JSON.stringify(nextTokens)
  return JSON.stringify({ ...record, tokens: nextTokens })
}
