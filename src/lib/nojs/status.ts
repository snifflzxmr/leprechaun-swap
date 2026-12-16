import { getMayaActionsByTxid, getMayaTxStatus } from '@/lib/mayachain-api'
import { getThorActionsByTxid, getThorTxStatus } from '@/lib/thorchain-api'
import {
  lookupSwapStatus,
  normalizeLookupInput,
  viewFromPublicRecord,
  type StatusLookup,
  type SwapStatusView
} from '@/lib/swap-status'
import { stagesFromNode, type StageRow } from '@/lib/nojs/progress'

export type NojsLookup = {
  lookup: StatusLookup
  stages: StageRow[]
  hash?: string
}

function rank(view: SwapStatusView): number {
  if (view.status === 'completed' || view.status === 'refunded') return 3
  if (view.sent.ticker !== '—') return 2
  return 1
}

async function loadNetwork(network: 'thor' | 'maya', hash: string) {
  const actionsCall = network === 'thor' ? getThorActionsByTxid(hash) : getMayaActionsByTxid(hash)
  const statusCall = network === 'thor' ? getThorTxStatus(hash) : getMayaTxStatus(hash)
  const [actionsResult, statusResult] = await Promise.allSettled([actionsCall, statusCall])
  if (actionsResult.status === 'rejected' && statusResult.status === 'rejected') {
    return { failed: true as const, view: null, stages: undefined }
  }
  const actions = actionsResult.status === 'fulfilled' ? actionsResult.value?.actions : undefined
  const list = Array.isArray(actions) ? actions : []
  const refund = list.find(action => action.type === 'refund' && action.status === 'success')
  const swap = list.find(action => action.type === 'swap')
  const action = refund ?? swap ?? list[0]
  const node = statusResult.status === 'fulfilled' ? statusResult.value : undefined
  const stages = node?.stages && typeof node.stages === 'object' ? (node.stages as Record<string, unknown>) : undefined
  return {
    failed: false as const,
    view: viewFromPublicRecord(action, node, network === 'maya' ? 'maya' : undefined),
    stages
  }
}

export async function lookupNojsStatus(raw: string, secret?: string): Promise<NojsLookup> {
  const parsed = normalizeLookupInput(raw)
  if (parsed.kind === 'order') {
    const lookup = await lookupSwapStatus(parsed.id, 'private', secret)
    return { lookup, stages: [], hash: parsed.id }
  }
  if (parsed.kind !== 'tx') return { lookup: { kind: 'invalid' }, stages: [] }

  const [thor, maya] = await Promise.all([loadNetwork('thor', parsed.hash), loadNetwork('maya', parsed.hash)])
  const found = [thor, maya].filter(record => record.view).sort((a, b) => rank(b.view as SwapStatusView) - rank(a.view as SwapStatusView))
  const best = found[0]
  if (best?.view) return { lookup: { kind: 'found', swap: best.view }, stages: stagesFromNode(best.stages), hash: parsed.hash }
  if (thor.failed && maya.failed) return { lookup: { kind: 'unavailable' }, stages: [], hash: parsed.hash }
  return { lookup: { kind: 'not_found' }, stages: [], hash: parsed.hash }
}
