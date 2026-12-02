import { getMayaActionsByTxid, getMayaTxStatus } from './mayachain-api'
import { getThorActionsByTxid, getThorTxStatus } from './thorchain-api'
import { upstreamFetch } from '@/lib/upstream'
import {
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

async function lookupPrivate(id: string): Promise<StatusLookup> {
  if (!process.env.USWAP_API_KEY?.trim()) return { kind: 'private_unavailable' }
  const tracked = await trackSwap({ hash: id, provider: 'HOUDINI', providerSwapId: id })
  if (tracked === 'unavailable') return { kind: 'unavailable' }
  if (!tracked) return { kind: 'not_found' }
  const swap = viewFromTracker(tracked, 'private')
  return swap ? { kind: 'found', swap } : { kind: 'not_found' }
}

export async function lookupSwapStatus(raw: string, network: StatusNetwork): Promise<StatusLookup> {
  const parsed = resolveLookup(raw, network)
  if (parsed.kind === 'invalid') return { kind: 'invalid' }
  if (parsed.kind === 'private') return lookupPrivate(parsed.id)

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
