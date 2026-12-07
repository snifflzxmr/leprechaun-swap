import type { SwapViewStatus } from '@/lib/swap-status-model'

export type StageState = 'done' | 'current' | 'waiting'

export type StageRow = {
  id: string
  label: string
  state: StageState
  detail?: string
}

type StageFlag = { completed?: boolean; started?: boolean; remaining_confirmation_seconds?: number }

const ORDER = [
  'inbound_observed',
  'inbound_confirmation_counted',
  'inbound_finalised',
  'swap_finalised',
  'outbound_delay',
  'outbound_signed'
] as const

const LABELS: Record<(typeof ORDER)[number], string> = {
  inbound_observed: 'Seen on the source chain',
  inbound_confirmation_counted: 'Confirmations counted',
  inbound_finalised: 'Inbound final',
  swap_finalised: 'Swap final',
  outbound_delay: 'Outbound delay',
  outbound_signed: 'Outbound signed'
}

function known(value: unknown): value is StageFlag {
  if (!value || typeof value !== 'object') return false
  const stage = value as StageFlag
  return typeof stage.completed === 'boolean' || typeof stage.started === 'boolean' || typeof stage.remaining_confirmation_seconds === 'number'
}

export function stagesFromNode(stages: Record<string, unknown> | undefined): StageRow[] {
  if (!stages) return []
  const present = ORDER.filter(id => known(stages[id]))
  const flags = present.map(id => stages[id] as StageFlag)
  const firstOpen = flags.findIndex(flag => flag.completed !== true)
  return present.map((id, index) => {
    const flag = flags[index]
    const done = flag?.completed === true
    let detail: string | undefined
    const remaining = flag?.remaining_confirmation_seconds
    if (id === 'inbound_confirmation_counted' && typeof remaining === 'number' && remaining > 0 && !done) {
      detail = `${remaining} seconds of confirmations left`
    }
    const state: StageState = done ? 'done' : index === firstOpen ? 'current' : 'waiting'
    return { id, label: LABELS[id], state, detail }
  })
}

export function statusRefreshes(status: SwapViewStatus | 'lookup'): boolean {
  return status === 'lookup' || status === 'pending' || status === 'confirming'
}
