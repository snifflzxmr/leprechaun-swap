// Two-hop routed swaps. Used when a direct THORChain or Maya route is missing
// or halted: sell into a shared bridge asset, then swap that asset onward.
// Execution is two deposits through the user's own bridge wallet. A THORChain
// outbound cannot carry a Maya swap memo, so hop 1 never pays hop 2's vault.

import { isDeniedAssetId, isDeniedChain } from './denied-assets.ts'
import { chainOfIdentifier, type ChainLive } from './chain-status.ts'
import { isXmrAssetId } from './xmr.ts'
import { isZanoAssetId } from './zano.ts'

export type HopProtocol = 'thor' | 'maya' | 'private'

export type RoutedAssetRef = {
  identifier: string
  chain: string
  ticker: string
  decimals?: number
  providers?: readonly string[]
}

export type HopFee = {
  type?: string
  amount?: string
  asset?: string
}

export type HopQuote = {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  expectedBuyAmount: string
  expectedBuyAmountMaxSlippage?: string
  providers: string[]
  estimatedTime?: { total?: number; inbound?: number; outbound?: number; swap?: number }
  fees?: HopFee[]
  inboundAddress?: string
  memo?: string
  expiration?: string | number
  destinationAddress?: string
  refundAddress?: string
  sourceAddress?: string
  meta?: { slippageBps?: number }
  recommendedMinAmountIn?: string
  dustThreshold?: string
  privateHop?: {
    provider: string
    engine: string
    kyc: 'A'
    logPolicy: 'A'
    floating: true
    tradeId?: string
    secret?: string
  }
}

export type RoutedQuote = {
  kind: 'routed'
  sellAsset: string
  buyAsset: string
  sellAmount: string
  bridgeAsset: string
  hop1: HopQuote
  hop2: HopQuote
  hop3?: HopQuote
  hops?: HopQuote[]
  hop1Protocol: HopProtocol
  hop2Protocol: HopProtocol
  hop3Protocol?: HopProtocol
  hopProtocols?: HopProtocol[]
  expectedBuyAmount: string
  estimatedSeconds: number
  path: string[]
  usesPrivate?: boolean
  bridgeAssets?: string[]
}

export type HopQuoteRequest = {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  destinationAddress?: string
  refundAddress?: string
  sourceAddress?: string
  providers?: string[]
}

export type HopQuoteFn = (request: HopQuoteRequest) => Promise<HopQuote>

export type DiscoverInput = {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  sellTicker?: string
  buyTicker?: string
  assets?: readonly RoutedAssetRef[]
  status?: readonly ChainLive[]
  quoteHop: HopQuoteFn
  quotePrivate?: HopQuoteFn
}

export type DiscoverFailure = {
  ok: false
  error: string
  hop?: 1 | 2
  minimumAmount?: string
  minimumTicker?: string
}

export type DiscoverSuccess = { ok: true; quote: RoutedQuote }

export type DiscoverResult = DiscoverSuccess | DiscoverFailure

export const BRIDGE_PRIORITY = [
  'BTC.BTC',
  'ETH.ETH',
  'ARB.ETH',
  'LTC.LTC',
  'BCH.BCH',
  'DOGE.DOGE',
  'AVAX.AVAX',
  'BSC.BNB',
  'GAIA.ATOM'
] as const

const THOR_PROVIDERS = new Set(['THORCHAIN', 'THORCHAIN_STREAMING'])
const MAYA_PROVIDERS = new Set(['MAYACHAIN', 'MAYACHAIN_STREAMING'])

const SKIP_BRIDGE_CHAINS = new Set(['ZEC', 'ZCASH', 'XMR', 'ZANO', 'XRD', 'KUJI'])

export function protocolDecimals(assetId: string): number {
  return assetId.trim().toUpperCase() === 'MAYA.CACAO' ? 10 : 8
}

export function tickerOf(assetId: string, fallback?: string): string {
  if (fallback) return fallback
  const parts = assetId.split(/[./-]/)
  return (parts[1] || parts[0] || assetId).toUpperCase()
}

export function familyOfProvider(provider: string | undefined): HopProtocol | undefined {
  if (!provider) return undefined
  const upper = provider.toUpperCase()
  if (upper === 'KYCRIP' || upper.includes('PRIVATE')) return 'private'
  if (THOR_PROVIDERS.has(upper) || upper.includes('THOR')) return 'thor'
  if (MAYA_PROVIDERS.has(upper) || upper.includes('MAYA')) return 'maya'
  return undefined
}

export function familiesOfAsset(asset: RoutedAssetRef | string): HopProtocol[] {
  const identifier = typeof asset === 'string' ? asset : asset.identifier
  const providers = typeof asset === 'string' ? undefined : asset.providers
  const chain = chainOfIdentifier(identifier)
  // Maya lists THOR.RUNE and THORChain can list MAYA.CACAO. Those rows are
  // still native to one protocol, even when the other token list names them.
  if (chain === 'THOR' && identifier.toUpperCase().startsWith('THOR.')) return ['thor']
  if (chain === 'MAYA' && identifier.toUpperCase().startsWith('MAYA.')) return ['maya']
  const found = new Set<HopProtocol>()
  for (const provider of providers ?? []) {
    const family = familyOfProvider(provider)
    if (family && family !== 'private') found.add(family)
  }
  if (found.size > 0) return [...found]
  if (chain === 'THOR') return ['thor']
  if (chain === 'MAYA') return ['maya']
  return ['thor', 'maya']
}

export function hopProtocol(from: RoutedAssetRef | string, to: RoutedAssetRef | string): HopProtocol | 'either' {
  const fromFamilies = familiesOfAsset(from)
  const toFamilies = familiesOfAsset(to)
  const shared = fromFamilies.filter(family => toFamilies.includes(family))
  if (shared.length === 1) return shared[0]
  if (fromFamilies.length === 1) return fromFamilies[0]
  if (toFamilies.length === 1) return toFamilies[0]
  return 'either'
}

export function providersForHop(protocol: HopProtocol | 'either'): string[] {
  if (protocol === 'thor') return ['THORCHAIN']
  if (protocol === 'maya') return ['MAYACHAIN']
  if (protocol === 'private') return ['KYCRIP']
  return ['THORCHAIN', 'MAYACHAIN']
}

function assetRef(identifier: string, assets?: readonly RoutedAssetRef[]): RoutedAssetRef {
  const match = assets?.find(asset => asset.identifier.toUpperCase() === identifier.toUpperCase())
  if (match) return match
  return {
    identifier,
    chain: chainOfIdentifier(identifier),
    ticker: tickerOf(identifier)
  }
}

function chainOpen(protocol: HopProtocol | 'either', chain: string, status?: readonly ChainLive[]): boolean {
  if (!status?.length) return true
  const code = chain.toUpperCase()
  if (code === 'THOR') return protocol !== 'maya' || status.find(row => row.chain === 'THOR')?.maya !== 'paused'
  if (code === 'MAYA') return protocol !== 'thor' || status.find(row => row.chain === 'MAYA')?.thor !== 'paused'
  const row = status.find(item => item.chain === code)
  // A loaded status names every L1 that protocol can trade. A missing row
  // means that hop cannot use the chain, so the bridge is skipped.
  if (!row) return false
  if (protocol === 'thor') return row.thor === 'up'
  if (protocol === 'maya') return row.maya === 'up'
  return row.thor === 'up' || row.maya === 'up'
}

export function isExcludedBridge(identifier: string): boolean {
  if (isDeniedAssetId(identifier) || isXmrAssetId(identifier) || isZanoAssetId(identifier)) return true
  const chain = chainOfIdentifier(identifier)
  return isDeniedChain(chain) || SKIP_BRIDGE_CHAINS.has(chain)
}

export function candidateBridges(
  sellAsset: string,
  buyAsset: string,
  assets?: readonly RoutedAssetRef[],
  status?: readonly ChainLive[]
): string[] {
  const sell = sellAsset.toUpperCase()
  const buy = buyAsset.toUpperCase()
  const listed = new Set(
    (assets ?? [])
      .map(asset => asset.identifier.toUpperCase())
      .filter(id => id && !isExcludedBridge(id))
  )
  const ordered: string[] = []
  const push = (id: string) => {
    const upper = id.toUpperCase()
    if (upper === sell || upper === buy) return
    if (isExcludedBridge(upper)) return
    if (listed.size > 0 && !listed.has(upper) && !(BRIDGE_PRIORITY as readonly string[]).includes(upper)) return
    if (!ordered.includes(upper)) ordered.push(upper)
  }
  for (const id of BRIDGE_PRIORITY) push(id)
  for (const id of listed) {
    if ((BRIDGE_PRIORITY as readonly string[]).includes(id)) continue
    const ref = assetRef(id, assets)
    if (ref.identifier.includes('-') || ref.identifier.includes('~') || ref.identifier.includes('/')) continue
    if (ref.ticker && ref.chain && ref.ticker.toUpperCase() === ref.chain.toUpperCase()) push(id)
  }

  const sellRef = assetRef(sellAsset, assets)
  const buyRef = assetRef(buyAsset, assets)
  return ordered.filter(bridge => {
    const bridgeRef = assetRef(bridge, assets)
    const hop1 = hopProtocol(sellRef, bridgeRef)
    const hop2 = hopProtocol(bridgeRef, buyRef)
    if (hop1 === 'either' && hop2 === 'either') {
      // Same-protocol 2-hop is only useful when a direct route is already gone.
    }
    if (!chainOpen(hop1, sellRef.chain, status)) return false
    if (!chainOpen(hop1, bridgeRef.chain, status)) return false
    if (!chainOpen(hop2, bridgeRef.chain, status)) return false
    if (!chainOpen(hop2, buyRef.chain, status)) return false
    return true
  })
}

export function humanFromBase(amount: string, decimals: number): string | undefined {
  if (!/^-?\d+$/.test(amount)) return undefined
  const negative = amount.startsWith('-')
  const digits = amount.replace('-', '').replace(/^0+/, '') || '0'
  const padded = digits.padStart(decimals + 1, '0')
  const whole = padded.slice(0, -decimals).replace(/^0+/, '') || '0'
  const frac = padded.slice(-decimals).replace(/0+$/, '')
  const text = frac ? `${whole}.${frac}` : whole
  return negative ? `-${text}` : text
}

export function baseFromHuman(amount: string, decimals: number): string | undefined {
  const trimmed = amount.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return undefined
  const [whole, frac = ''] = trimmed.split('.')
  if (frac.length > decimals) return undefined
  const digits = `${whole}${frac.padEnd(decimals, '0')}`.replace(/^0+/, '') || '0'
  return digits
}

export function compareAmounts(a: string, b: string): number {
  const left = Number(a)
  const right = Number(b)
  if (!Number.isFinite(left) || !Number.isFinite(right)) return a.localeCompare(b)
  return left === right ? 0 : left > right ? 1 : -1
}

export function parseRecommendedMin(message: string, assetId: string): string | undefined {
  const match = message.match(/recommended_min_amount_in:\s*(\d+)/i)
  if (!match?.[1]) return undefined
  return humanFromBase(match[1], protocolDecimals(assetId))
}

export function isMinAmountError(message: string): boolean {
  const lower = message.toLowerCase()
  return (
    lower.includes('min swap amount') ||
    lower.includes('less than min') ||
    lower.includes('dust threshold') ||
    lower.includes('recommended_min_amount_in') ||
    lower.includes('not enough asset to pay for fees') ||
    lower.includes('amount less than')
  )
}

export function formatRoutedAmount(amount: string, digits = 6): string {
  const value = Number(amount)
  if (!Number.isFinite(value)) return amount
  const text = value.toFixed(digits).replace(/\.?0+$/, '')
  return text || '0'
}

export function minimumAmountMessage(amount: string, ticker: string, hop: 1 | 2): string {
  const shown = formatRoutedAmount(amount, 4)
  if (hop === 1) {
    return `This routed swap needs at least ${shown} ${ticker} so the first hop can pay the outbound fee.`
  }
  return `This routed swap needs at least ${shown} ${ticker} so the second hop clears its minimum.`
}

function hopErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string') return error
  return 'This hop could not be quoted.'
}

function secondsOf(quote: HopQuote): number {
  const total = quote.estimatedTime?.total
  return typeof total === 'number' && Number.isFinite(total) && total > 0 ? total : 0
}

export function combineHops(input: {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  sellTicker?: string
  buyTicker?: string
  bridgeAsset: string
  hop1: HopQuote
  hop2: HopQuote
}): RoutedQuote {
  const hop1Protocol = familyOfProvider(input.hop1.providers[0]) ?? 'thor'
  const hop2Protocol = familyOfProvider(input.hop2.providers[0]) ?? 'maya'
  return {
    kind: 'routed',
    sellAsset: input.sellAsset,
    buyAsset: input.buyAsset,
    sellAmount: input.sellAmount,
    bridgeAsset: input.bridgeAsset,
    hop1: input.hop1,
    hop2: input.hop2,
    hop1Protocol,
    hop2Protocol,
    expectedBuyAmount: input.hop2.expectedBuyAmount,
    estimatedSeconds: secondsOf(input.hop1) + secondsOf(input.hop2),
    path: [tickerOf(input.sellAsset, input.sellTicker), tickerOf(input.bridgeAsset), tickerOf(input.buyAsset, input.buyTicker)]
  }
}

export function protocolLabel(protocol: HopProtocol): string {
  if (protocol === 'maya') return 'Maya Protocol'
  if (protocol === 'private') return 'Private A/A'
  return 'THORChain'
}

export function routedHops(quote: RoutedQuote): HopQuote[] {
  if (quote.hops?.length) return quote.hops
  return quote.hop3 ? [quote.hop1, quote.hop2, quote.hop3] : [quote.hop1, quote.hop2]
}

export function routedProtocols(quote: RoutedQuote): HopProtocol[] {
  if (quote.hopProtocols?.length) return quote.hopProtocols
  return quote.hop3Protocol ? [quote.hop1Protocol, quote.hop2Protocol, quote.hop3Protocol] : [quote.hop1Protocol, quote.hop2Protocol]
}

async function quoteBridge(
  input: DiscoverInput,
  bridge: string
): Promise<{ quote?: RoutedQuote; failure?: DiscoverFailure }> {
  const sellRef = assetRef(input.sellAsset, input.assets)
  const buyRef = assetRef(input.buyAsset, input.assets)
  const bridgeRef = assetRef(bridge, input.assets)
  const hop1Protocol = hopProtocol(sellRef, bridgeRef)
  const hop2Protocol = hopProtocol(bridgeRef, buyRef)

  let hop1: HopQuote
  try {
    hop1 = await input.quoteHop({
      sellAsset: input.sellAsset,
      buyAsset: bridge,
      sellAmount: input.sellAmount,
      providers: providersForHop(hop1Protocol)
    })
  } catch (error) {
    const message = hopErrorMessage(error)
    const minimum = parseRecommendedMin(message, input.sellAsset)
    if (minimum || isMinAmountError(message)) {
      return {
        failure: {
          ok: false,
          hop: 1,
          minimumAmount: minimum,
          minimumTicker: tickerOf(input.sellAsset, input.sellTicker),
          error: minimum
            ? minimumAmountMessage(minimum, tickerOf(input.sellAsset, input.sellTicker), 1)
            : `The first hop needs a larger amount. ${message}`
        }
      }
    }
    return { failure: { ok: false, hop: 1, error: message } }
  }

  if (!hop1.expectedBuyAmount || compareAmounts(hop1.expectedBuyAmount, '0') <= 0) {
    return { failure: { ok: false, hop: 1, error: 'The first hop did not return an amount.' } }
  }

  try {
    const hop2 = await input.quoteHop({
      sellAsset: bridge,
      buyAsset: input.buyAsset,
      sellAmount: hop1.expectedBuyAmount,
      providers: providersForHop(hop2Protocol)
    })
    if (!hop2.expectedBuyAmount || compareAmounts(hop2.expectedBuyAmount, '0') <= 0) {
      return { failure: { ok: false, hop: 2, error: 'The second hop did not return an amount.' } }
    }
    return {
      quote: combineHops({
        sellAsset: input.sellAsset,
        buyAsset: input.buyAsset,
        sellAmount: input.sellAmount,
        sellTicker: input.sellTicker,
        buyTicker: input.buyTicker,
        bridgeAsset: bridge,
        hop1,
        hop2
      })
    }
  } catch (error) {
    const message = hopErrorMessage(error)
    if (isMinAmountError(message)) {
      return {
        failure: {
          ok: false,
          hop: 2,
          minimumAmount: hop1.expectedBuyAmount,
          minimumTicker: tickerOf(bridge),
          error: `Hop 1 would pay about ${hop1.expectedBuyAmount} ${tickerOf(bridge)}, which is below the second hop minimum. Increase the ${tickerOf(input.sellAsset, input.sellTicker)} amount.`
        }
      }
    }
    return { failure: { ok: false, hop: 2, error: message } }
  }
}

const PRIVATE_INBOUND = ['LTC.LTC', 'ETH.ETH'] as const
const PRIVATE_OUTBOUND = ['BTC.BTC', 'ADA.ADA'] as const

function parsePrivateMin(message: string): string | undefined {
  const match = message.match(/minimum of\s*([0-9]*\.?[0-9]+)/i) || message.match(/below the minimum of\s*([0-9]*\.?[0-9]+)/i)
  return match?.[1]
}

function scaleAmount(sellAmount: string, hopOut: string, needed: string): string | undefined {
  const sell = Number(sellAmount)
  const out = Number(hopOut)
  const min = Number(needed)
  if (![sell, out, min].every(value => Number.isFinite(value) && value > 0)) return undefined
  const scaled = (sell * min * 1.08) / out
  if (!Number.isFinite(scaled) || scaled <= 0) return undefined
  return formatRoutedAmount(String(scaled), 4)
}

function protocolOpen(asset: string, other: string, status?: readonly ChainLive[], assets?: readonly RoutedAssetRef[]): boolean {
  const hop = hopProtocol(assetRef(asset, assets), assetRef(other, assets))
  return chainOpen(hop, chainOfIdentifier(asset), status) && chainOpen(hop, chainOfIdentifier(other), status)
}

export function candidatePrivatePaths(
  sellAsset: string,
  buyAsset: string,
  assets?: readonly RoutedAssetRef[],
  status?: readonly ChainLive[]
): string[][] {
  const sell = sellAsset.toUpperCase()
  const buy = buyAsset.toUpperCase()
  const paths: string[][] = []
  const push = (path: string[]) => {
    if (path.some(id => isExcludedBridge(id) && id !== sell && id !== buy)) return
    if (path.some(id => isDeniedAssetId(id))) return
    const key = path.join('>')
    if (!paths.some(item => item.join('>') === key)) paths.push(path)
  }

  for (const out of PRIVATE_OUTBOUND) {
    if (out === sell || out === buy) continue
    if (sell !== out && protocolOpen(out, buy, status, assets) && hopProtocol(assetRef(out, assets), assetRef(buy, assets)) !== 'thor') {
      push([sell, out, buy])
    }
  }
  for (const inbound of PRIVATE_INBOUND) {
    if (inbound === sell || inbound === buy) continue
    if (protocolOpen(sell, inbound, status, assets)) {
      for (const out of PRIVATE_OUTBOUND) {
        if (out === sell || out === buy) continue
        if (protocolOpen(out, buy, status, assets)) push([sell, inbound, out, buy])
      }
    }
  }
  return paths
}

function combinePrivateRoute(input: {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  sellTicker?: string
  buyTicker?: string
  hops: HopQuote[]
  assets: string[]
}): RoutedQuote {
  const protocols = input.hops.map(hop => familyOfProvider(hop.providers[0]) ?? 'thor')
  const path = input.assets.map((id, index) => tickerOf(id, index === 0 ? input.sellTicker : index === input.assets.length - 1 ? input.buyTicker : undefined))
  return {
    kind: 'routed',
    sellAsset: input.sellAsset,
    buyAsset: input.buyAsset,
    sellAmount: input.sellAmount,
    bridgeAsset: input.assets[1],
    hop1: input.hops[0],
    hop2: input.hops[1],
    hop3: input.hops[2],
    hops: input.hops,
    hop1Protocol: protocols[0],
    hop2Protocol: protocols[1],
    hop3Protocol: protocols[2],
    hopProtocols: protocols,
    expectedBuyAmount: input.hops[input.hops.length - 1].expectedBuyAmount,
    estimatedSeconds: input.hops.reduce((sum, hop) => sum + secondsOf(hop), 0),
    path,
    usesPrivate: true,
    bridgeAssets: input.assets.slice(1, -1)
  }
}

function isPrivateBridgeHop(sellAsset: string, buyAsset: string): boolean {
  const sell = sellAsset.toUpperCase()
  const buy = buyAsset.toUpperCase()
  return (
    ((PRIVATE_INBOUND as readonly string[]).includes(sell) || (PRIVATE_OUTBOUND as readonly string[]).includes(sell)) &&
    ((PRIVATE_INBOUND as readonly string[]).includes(buy) || (PRIVATE_OUTBOUND as readonly string[]).includes(buy)) &&
    sell !== buy
  )
}

async function quotePrivatePath(
  input: DiscoverInput,
  path: string[]
): Promise<{ quote?: RoutedQuote; failure?: DiscoverFailure }> {
  if (!input.quotePrivate) return { failure: { ok: false, error: 'No open bridge is available for this pair right now.' } }
  const hops: HopQuote[] = []
  let amount = input.sellAmount
  for (let i = 0; i < path.length - 1; i += 1) {
    const sellAsset = path[i]
    const buyAsset = path[i + 1]
    const sellRef = assetRef(sellAsset, input.assets)
    const buyRef = assetRef(buyAsset, input.assets)
    const usePrivate = isPrivateBridgeHop(sellAsset, buyAsset)
    try {
      const hop = usePrivate
        ? await input.quotePrivate({ sellAsset, buyAsset, sellAmount: amount })
        : await input.quoteHop({
            sellAsset,
            buyAsset,
            sellAmount: amount,
            providers: providersForHop(hopProtocol(sellRef, buyRef))
          })
      if (!hop.expectedBuyAmount || compareAmounts(hop.expectedBuyAmount, '0') <= 0) {
        return { failure: { ok: false, hop: (i + 1) as 1 | 2, error: 'A hop did not return an amount.' } }
      }
      hops.push(hop)
      amount = hop.expectedBuyAmount
    } catch (error) {
      const message = hopErrorMessage(error)
      const privateMin = parsePrivateMin(message) || (usePrivate ? hops[hops.length - 1]?.recommendedMinAmountIn : undefined)
      if (privateMin || isMinAmountError(message) || message.toLowerCase().includes('below the minimum') || message.toLowerCase().includes('amount is below')) {
        const ticker = tickerOf(input.sellAsset, input.sellTicker)
        const hopMin = privateMin || parseRecommendedMin(message, sellAsset)
        const needed = i === 0 ? hopMin : hops[0] && hopMin ? scaleAmount(input.sellAmount, hops[0].expectedBuyAmount, hopMin) : undefined
        const hopMinTicker = tickerOf(sellAsset)
        return {
          failure: {
            ok: false,
            hop: i === 0 ? 1 : 2,
            minimumAmount: needed,
            minimumTicker: ticker,
            error: needed
              ? `This routed swap needs at least ${needed} ${ticker} so the Private hop clears its minimum${hopMin ? ` of ${hopMin} ${hopMinTicker}` : ''}.`
              : `This routed swap needs a larger ${ticker} amount so the Private hop clears its minimum.`
          }
        }
      }
      return { failure: { ok: false, hop: Math.min(i + 1, 2) as 1 | 2, error: message } }
    }
  }
  return {
    quote: combinePrivateRoute({
      sellAsset: input.sellAsset,
      buyAsset: input.buyAsset,
      sellAmount: input.sellAmount,
      sellTicker: input.sellTicker,
      buyTicker: input.buyTicker,
      hops,
      assets: path
    })
  }
}

async function discoverPrivateFallback(input: DiscoverInput): Promise<DiscoverResult | undefined> {
  if (!input.quotePrivate) return undefined
  const paths = candidatePrivatePaths(input.sellAsset, input.buyAsset, input.assets, input.status)
  if (paths.length === 0) return undefined
  const successes: RoutedQuote[] = []
  const failures: DiscoverFailure[] = []
  for (const path of paths) {
    const result = await quotePrivatePath(input, path)
    if (result.quote) successes.push(result.quote)
    else if (result.failure) failures.push(result.failure)
  }
  if (successes.length > 0) {
    successes.sort((a, b) => compareAmounts(b.expectedBuyAmount, a.expectedBuyAmount))
    return { ok: true, quote: successes[0] }
  }
  const minFailures = failures.filter(item => item.minimumAmount || item.error.toLowerCase().includes('private hop'))
  if (minFailures.length > 0) {
    minFailures.sort((a, b) => compareAmounts(a.minimumAmount || '999999', b.minimumAmount || '999999'))
    return minFailures[0]
  }
  return undefined
}

export async function discoverRoutedQuote(input: DiscoverInput): Promise<DiscoverResult> {
  if (isDeniedAssetId(input.sellAsset) || isDeniedAssetId(input.buyAsset)) {
    return { ok: false, error: 'This pair is not available.' }
  }
  if (input.sellAsset.toUpperCase() === input.buyAsset.toUpperCase()) {
    return { ok: false, error: 'Source and Target cannot be the same' }
  }
  if (!input.sellAmount || compareAmounts(input.sellAmount, '0') <= 0) {
    return { ok: false, error: 'Amount cannot be zero' }
  }

  const bridges = candidateBridges(input.sellAsset, input.buyAsset, input.assets, input.status)
  const successes: RoutedQuote[] = []
  const failures: DiscoverFailure[] = []
  for (const bridge of bridges) {
    const result = await quoteBridge(input, bridge)
    if (result.quote) successes.push(result.quote)
    else if (result.failure) failures.push(result.failure)
    // Prefer the first open liquid bridge once it quotes, unless a later one
    // is meaningfully better. Checking every candidate keeps a halted BTC hop
    // from blocking ETH when ETH is open.
  }

  if (successes.length > 0) {
    successes.sort((a, b) => compareAmounts(b.expectedBuyAmount, a.expectedBuyAmount))
    return { ok: true, quote: successes[0] }
  }

  const minFailure = failures.find(item => item.minimumAmount || item.error.toLowerCase().includes('minimum') || item.error.toLowerCase().includes('larger amount'))
  if (minFailure && bridges.length > 0) return minFailure

  const privateResult = await discoverPrivateFallback(input)
  if (privateResult) return privateResult

  if (bridges.length === 0) {
    return { ok: false, error: 'No open bridge is available for this pair right now.' }
  }
  if (minFailure) return minFailure
  return { ok: false, error: 'No route is available for this pair right now.' }
}

export function hop2SellAmount(received: string | undefined, fallback: string): string {
  const value = received?.trim()
  if (value && compareAmounts(value, '0') > 0) return value
  return fallback
}
