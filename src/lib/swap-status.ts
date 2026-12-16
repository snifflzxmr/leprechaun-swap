import { getMayaActionsByTxid, getMayaTxStatus } from './mayachain-api'
import { getThorActionsByTxid, getThorTxStatus } from './thorchain-api'
import { KycRipError, lookupPrivateOrder } from '@/lib/kyc-rip'
import { presentPrivateOrder } from '@/lib/kyc-rip-map'
import { upstreamFetch } from '@/lib/upstream'
import {
  explorerTxUrl,
  resolveLookup,
  viewFromPublicRecord,
  viewFromTracker,
  type StatusLookup,
  type StatusNetwork,
  type SwapStatusView
} from './swap-status-model'

export {
  assetCaption,
  classifySwap,
  explorerTxUrl,
  formatBaseAmount,
  normalizeLookupInput,
  parseAsset,
  parseNetwork,
  viewFromPublicRecord,
  type StatusAmount,
  type StatusDetail,
  type StatusLink,
  type StatusLookup,
  type StatusNetwork,
  type SwapStatusView,
  type SwapViewStatus
} from './swap-status-model'

async function readJson(url: string, body: Record<string, string>, key: string) {
  const res = await upstreamFetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000)
  })
  return res
}

async function trackSwap(body: Record<string, string>): Promise<Record<string, unknown> | null | 'unavailable'> {
  const key = process.env.USWAP_API_KEY?.trim()
  if (!key) return null
  const base = (process.env.USWAP_API_URL || 'https://api.thorchain.org/v1').replace(/\/$/, '')
  try {
    const res = await readJson(`${base}/track`, body, key)
    if (res.status === 404) return null
    if (!res.ok) return 'unavailable'
    const data = (await res.json()) as unknown
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    if ('error' in data && data.error) return null
    return data as Record<string, unknown>
  } catch {
    return 'unavailable'
  }
}

async function loadNetwork(
  network: 'thor' | 'maya',
  hash: string
): Promise<{ failed: boolean; view: SwapStatusView | null }> {
  const actionsCall = network === 'thor' ? getThorActionsByTxid(hash) : getMayaActionsByTxid(hash)
  const statusCall = network === 'thor' ? getThorTxStatus(hash) : getMayaTxStatus(hash)
  const [actionsResult, statusResult] = await Promise.allSettled([actionsCall, statusCall])
  if (actionsResult.status === 'rejected' && statusResult.status === 'rejected') return { failed: true, view: null }

  const actions = actionsResult.status === 'fulfilled' ? actionsResult.value?.actions : undefined
  const list = Array.isArray(actions) ? actions : []
  const refund = list.find(action => action.type === 'refund' && action.status === 'success')
  const swap = list.find(action => action.type === 'swap')
  const action = refund ?? swap ?? list[0]
  const node = statusResult.status === 'fulfilled' ? statusResult.value : undefined
  return { failed: false, view: viewFromPublicRecord(action, node, network === 'maya' ? 'maya' : undefined) }
}

const TICKER_CHAIN: Record<string, string> = {
  BTC: 'BTC',
  ETH: 'ETH',
  SOL: 'SOL',
  LTC: 'LTC',
  DOGE: 'DOGE',
  BCH: 'BCH',
  XRP: 'XRP',
  TRX: 'TRON',
  BNB: 'BSC',
  ADA: 'ADA',
  ATOM: 'GAIA',
  DASH: 'DASH',
  NEAR: 'NEAR',
  AVAX: 'AVAX',
  POL: 'POL',
  SUI: 'SUI',
  TON: 'TON',
  RUNE: 'THOR',
  OP: 'OP'
}

async function lookupPrivate(id: string, secret?: string): Promise<StatusLookup> {
  try {
    const order = await lookupPrivateOrder(id, undefined, secret)
    if (!order) return { kind: 'not_found' }
    const tracking = presentPrivateOrder(order)
    const sentChain = order.fromTicker ? TICKER_CHAIN[order.fromTicker.toUpperCase()] : undefined
    const receivedChain = order.toTicker ? TICKER_CHAIN[order.toTicker.toUpperCase()] : undefined
    const inboundHash = tracking.depositSeen ? tracking.hash : undefined
    const swap: SwapStatusView = {
      status: tracking.view,
      detail: tracking.detail,
      sent: {
        ticker: order.fromTicker || '—',
        caption: order.fromTicker || '—',
        amount: order.fromAmount || order.depositAmount
      },
      received: {
        ticker: order.toTicker || '—',
        caption: order.toTicker || '—',
        amount: order.toAmount,
        estimated: tracking.view !== 'completed' || undefined
      },
      inbound: inboundHash ? { hash: inboundHash, url: explorerTxUrl(sentChain, inboundHash) } : undefined,
      outbound: tracking.outHash ? { hash: tracking.outHash, url: explorerTxUrl(receivedChain, tracking.outHash) } : undefined,
      via: 'private'
    }
    return { kind: 'found', swap }
  } catch (error) {
    if (error instanceof KycRipError && (error.status === 404)) return { kind: 'not_found' }
    return { kind: 'unavailable' }
  }
}

export async function lookupSwapStatus(raw: string, network: StatusNetwork, secret?: string): Promise<StatusLookup> {
  const parsed = resolveLookup(raw, network)
  if (parsed.kind === 'invalid') return { kind: 'invalid' }
  if (parsed.kind === 'private') return lookupPrivate(parsed.id, secret)

  const networks: ('thor' | 'maya')[] = network === 'maya' ? ['maya'] : network === 'auto' ? ['thor', 'maya'] : ['thor']
  const [records, tracked] = await Promise.all([
    Promise.all(networks.map(name => loadNetwork(name, parsed.hash))),
    network === 'auto' ? trackSwap({ hash: parsed.hash }) : Promise.resolve(null)
  ])

  const views = records.map(record => record.view).filter((view): view is SwapStatusView => !!view)
  views.sort((a, b) => rank(b) - rank(a))
  if (views[0]) return { kind: 'found', swap: views[0] }

  if (tracked && tracked !== 'unavailable') {
    const swap = viewFromTracker(tracked)
    if (swap) return { kind: 'found', swap }
  }

  if (records.every(record => record.failed) && tracked === 'unavailable') return { kind: 'unavailable' }
  if (records.every(record => record.failed) && tracked == null) return { kind: 'unavailable' }
  return { kind: 'not_found' }
}

function rank(view: SwapStatusView): number {
  if (view.status === 'completed' || view.status === 'refunded') return 3
  if (view.sent.ticker !== '—') return 2
  return 1
}
