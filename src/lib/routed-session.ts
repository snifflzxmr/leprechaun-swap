// Active routed-swap progress stays in this browser only. Nothing here is
// posted to the server except the quotes and tracking lookups the hops already use.

import { isDeniedAssetId } from './denied-assets.ts'
import type { HopProtocol, RoutedQuote } from './routed-swap.ts'

export const ROUTED_SWAP_KEY = 'ls-routed-swap'

export type RoutedStep = 'setup' | 'hop1' | 'hop1-tracking' | 'hop2' | 'hop2-tracking' | 'done'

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
  intermediateAddress: string
  destinationAddress: string
  refundAddress?: string
  hop2Amount: string
  hop1ExpectedOut: string
  expectedBuyAmount: string
  hop1TxUid?: string
  hop1Hash?: string
  hop2TxUid?: string
  hop2Hash?: string
  step: RoutedStep
  createdAt: number
}

export type SessionStorageLike = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const STEPS: readonly RoutedStep[] = ['setup', 'hop1', 'hop1-tracking', 'hop2', 'hop2-tracking', 'done']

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
  return value === 'thor' || value === 'maya' ? value : undefined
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
    intermediateAddress: text(record.intermediateAddress) || '',
    destinationAddress: text(record.destinationAddress) || '',
    refundAddress: text(record.refundAddress),
    hop2Amount,
    hop1ExpectedOut,
    expectedBuyAmount,
    hop1TxUid: text(record.hop1TxUid),
    hop1Hash: text(record.hop1Hash),
    hop2TxUid: text(record.hop2TxUid),
    hop2Hash: text(record.hop2Hash),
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
    intermediateAddress: extras.intermediateAddress ?? '',
    destinationAddress: extras.destinationAddress ?? '',
    hop2Amount: quote.hop1.expectedBuyAmount,
    hop1ExpectedOut: quote.hop1.expectedBuyAmount,
    expectedBuyAmount: quote.expectedBuyAmount,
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
