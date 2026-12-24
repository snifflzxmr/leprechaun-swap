// Active routed-swap progress stays in this browser only. Nothing here is
// posted to the server except the quotes and tracking lookups the hops already use.

import { isDeniedAssetId } from './denied-assets.ts'
import { routedHops, routedProtocols, tickerOf, type HopProtocol, type HopQuote, type RoutedQuote } from './routed-swap.ts'

export const ROUTED_SWAP_KEY = 'ls-routed-swap'

export type RoutedStep =
  | 'setup'
  | 'hop1'
  | 'hop1-tracking'
  | 'hop2'
  | 'hop2-tracking'
  | 'hop3'
  | 'hop3-tracking'
  | 'done'

export type RoutedPrivateOrder = {
  hop: number
  tradeId: string
  secret?: string
  engine: string
  provider: string
}

export type RoutedSession = {
  id: string
  sellAsset: string
  buyAsset: string
  sellAmount: string
  sellTicker: string
  buyTicker: string
  bridgeAsset: string
  bridgeTicker: string
  hop1Protocol: HopProtocol
  hop2Protocol: HopProtocol
  hop3Protocol?: HopProtocol
  hopProtocols?: HopProtocol[]
  pathAssets?: string[]
  pathTickers?: string[]
  usesPrivate?: boolean
  intermediateAddress: string
  intermediateAddresses?: string[]
  destinationAddress: string
  refundAddress?: string
  hop2Amount: string
  hop1ExpectedOut: string
  hopAmounts?: string[]
  expectedBuyAmount: string
  hop1TxUid?: string
  hop1Hash?: string
  hop2TxUid?: string
  hop2Hash?: string
  hop3TxUid?: string
  hop3Hash?: string
  hopTxUids?: string[]
  hopHashes?: string[]
  privateOrders?: RoutedPrivateOrder[]
  hops?: HopQuote[]
  step: RoutedStep
  createdAt: number
}

export type SessionStorageLike = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const STEPS: readonly RoutedStep[] = [
  'setup',
  'hop1',
  'hop1-tracking',
  'hop2',
  'hop2-tracking',
  'hop3',
  'hop3-tracking',
  'done'
]

function memoryStorage(): SessionStorageLike {
  const data = new Map<string, string>()
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: key => {
      data.delete(key)
    }
  }
}

export function browserRoutedStorage(): SessionStorageLike {
  if (typeof window === 'undefined' || !window.localStorage) return memoryStorage()
  return window.localStorage
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  return value as Record<string, unknown>
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function protocol(value: unknown): HopProtocol | undefined {
  return value === 'thor' || value === 'maya' || value === 'private' ? value : undefined
}

function stringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const items = value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map(item => item.trim())
  return items.length ? items : undefined
}

export function parseRoutedSession(value: unknown): RoutedSession | undefined {
  const record = asRecord(value)
  if (!record) return undefined
  const step = STEPS.includes(record.step as RoutedStep) ? (record.step as RoutedStep) : undefined
  const hop1Protocol = protocol(record.hop1Protocol)
  const hop2Protocol = protocol(record.hop2Protocol)
  const sellAsset = text(record.sellAsset)
  const buyAsset = text(record.buyAsset)
  const bridgeAsset = text(record.bridgeAsset)
  if (!step || !hop1Protocol || !hop2Protocol || !sellAsset || !buyAsset || !bridgeAsset) return undefined
  if (isDeniedAssetId(sellAsset) || isDeniedAssetId(buyAsset) || isDeniedAssetId(bridgeAsset)) return undefined
  const pathAssets = stringList(record.pathAssets)
  if (pathAssets?.some(id => isDeniedAssetId(id))) return undefined
  const id = text(record.id)
  const sellAmount = text(record.sellAmount)
  const hop2Amount = text(record.hop2Amount)
  const hop1ExpectedOut = text(record.hop1ExpectedOut)
  const expectedBuyAmount = text(record.expectedBuyAmount)
  if (!id || !sellAmount || !hop2Amount || !hop1ExpectedOut || !expectedBuyAmount) return undefined
  return {
    id,
    sellAsset,
    buyAsset,
    sellAmount,
    sellTicker: text(record.sellTicker) || sellAsset,
    buyTicker: text(record.buyTicker) || buyAsset,
    bridgeAsset,
    bridgeTicker: text(record.bridgeTicker) || bridgeAsset,
    hop1Protocol,
    hop2Protocol,
    hop3Protocol: protocol(record.hop3Protocol),
    hopProtocols: Array.isArray(record.hopProtocols)
      ? record.hopProtocols.map(protocol).filter((item): item is HopProtocol => !!item)
      : undefined,
    pathAssets,
    pathTickers: stringList(record.pathTickers),
    usesPrivate: record.usesPrivate === true,
    intermediateAddress: text(record.intermediateAddress) || '',
    intermediateAddresses: stringList(record.intermediateAddresses),
    destinationAddress: text(record.destinationAddress) || '',
    refundAddress: text(record.refundAddress),
    hop2Amount,
    hop1ExpectedOut,
    hopAmounts: stringList(record.hopAmounts),
    expectedBuyAmount,
    hop1TxUid: text(record.hop1TxUid),
    hop1Hash: text(record.hop1Hash),
    hop2TxUid: text(record.hop2TxUid),
    hop2Hash: text(record.hop2Hash),
    hop3TxUid: text(record.hop3TxUid),
    hop3Hash: text(record.hop3Hash),
    hopTxUids: stringList(record.hopTxUids),
    hopHashes: stringList(record.hopHashes),
    privateOrders: Array.isArray(record.privateOrders)
      ? record.privateOrders.flatMap(item => {
          const row = asRecord(item)
          const tradeId = text(row?.tradeId)
          const engine = text(row?.engine)
          const provider = text(row?.provider)
          const hop = typeof row?.hop === 'number' ? row.hop : undefined
          if (!tradeId || !engine || !provider || !hop) return []
          return [{ hop, tradeId, engine, provider, secret: text(row?.secret) }]
        })
      : undefined,
    step,
    createdAt: typeof record.createdAt === 'number' ? record.createdAt : Date.now()
  }
}

export function loadRoutedSession(storage: SessionStorageLike = browserRoutedStorage()): RoutedSession | undefined {
  try {
    const raw = storage.getItem(ROUTED_SWAP_KEY)
    if (!raw) return undefined
    return parseRoutedSession(JSON.parse(raw) as unknown)
  } catch {
    return undefined
  }
}

export function saveRoutedSession(session: RoutedSession, storage: SessionStorageLike = browserRoutedStorage()): void {
  storage.setItem(ROUTED_SWAP_KEY, JSON.stringify(session))
}

export function clearRoutedSession(storage: SessionStorageLike = browserRoutedStorage()): void {
  storage.removeItem(ROUTED_SWAP_KEY)
}

export function sessionFromQuote(
  quote: RoutedQuote,
  extras: {
    id: string
    sellTicker: string
    buyTicker: string
    bridgeTicker: string
    intermediateAddress?: string
    destinationAddress?: string
  }
): RoutedSession {
  const hops = routedHops(quote)
  const protocols = routedProtocols(quote)
  const pathAssets = [quote.sellAsset, ...(quote.bridgeAssets ?? [quote.bridgeAsset]), quote.buyAsset]
  return {
    id: extras.id,
    sellAsset: quote.sellAsset,
    buyAsset: quote.buyAsset,
    sellAmount: quote.sellAmount,
    sellTicker: extras.sellTicker,
    buyTicker: extras.buyTicker,
    bridgeAsset: quote.bridgeAsset,
    bridgeTicker: extras.bridgeTicker,
    hop1Protocol: quote.hop1Protocol,
    hop2Protocol: quote.hop2Protocol,
    hop3Protocol: quote.hop3Protocol,
    hopProtocols: protocols,
    pathAssets,
    pathTickers: quote.path,
    usesPrivate: quote.usesPrivate === true,
    intermediateAddress: extras.intermediateAddress ?? '',
    intermediateAddresses: extras.intermediateAddress ? [extras.intermediateAddress] : [],
    destinationAddress: extras.destinationAddress ?? '',
    hop2Amount: quote.hop1.expectedBuyAmount,
    hop1ExpectedOut: quote.hop1.expectedBuyAmount,
    hopAmounts: hops.map(hop => hop.expectedBuyAmount),
    expectedBuyAmount: quote.expectedBuyAmount,
    hops,
    step: 'setup',
    createdAt: Date.now()
  }
}

export function advanceRoutedSession(session: RoutedSession, patch: Partial<RoutedSession>): RoutedSession {
  return { ...session, ...patch }
}

export function sessionMatchesPair(session: RoutedSession, sellAsset?: string, buyAsset?: string): boolean {
  if (!sellAsset || !buyAsset) return false
  return session.sellAsset.toUpperCase() === sellAsset.toUpperCase() && session.buyAsset.toUpperCase() === buyAsset.toUpperCase()
}

export function isRoutedSessionActive(session: RoutedSession | undefined): session is RoutedSession {
  return !!session && session.step !== 'done'
}

export function sessionHopCount(session: RoutedSession): number {
  return session.hopProtocols?.length || (session.hop3Protocol ? 3 : 2)
}

export function sessionPathLabel(session: RoutedSession): string {
  const tickers = session.pathTickers?.length
    ? session.pathTickers
    : [session.sellTicker, session.bridgeTicker, session.buyTicker]
  return tickers.join(' → ')
}

export function hopStep(hop: number, tracking = false): RoutedStep {
  if (hop <= 1) return tracking ? 'hop1-tracking' : 'hop1'
  if (hop === 2) return tracking ? 'hop2-tracking' : 'hop2'
  return tracking ? 'hop3-tracking' : 'hop3'
}

export function currentHopNumber(step: RoutedStep): number | undefined {
  if (step === 'hop1' || step === 'hop1-tracking') return 1
  if (step === 'hop2' || step === 'hop2-tracking') return 2
  if (step === 'hop3' || step === 'hop3-tracking') return 3
  return undefined
}

export function hopSellAsset(session: RoutedSession, hop: number): string {
  return session.pathAssets?.[hop - 1] || (hop === 1 ? session.sellAsset : session.bridgeAsset)
}

export function hopBuyAsset(session: RoutedSession, hop: number): string {
  return session.pathAssets?.[hop] || (hop === 1 ? session.bridgeAsset : session.buyAsset)
}

export function hopTicker(session: RoutedSession, assetIndex: number): string {
  return session.pathTickers?.[assetIndex] || tickerOf(session.pathAssets?.[assetIndex] || session.bridgeAsset)
}
