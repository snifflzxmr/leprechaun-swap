// Turns a THORNode tx status (and an optional Midgard action) into the stages
// the tracker draws. No network calls.

export type StageState = 'waiting' | 'active' | 'done' | 'refunded'

export type TrackStage = {
  id: 'observed' | 'confirmations' | 'finalised' | 'swap' | 'outbound_signed' | 'outbound_sent' | 'refund'
  state: StageState
  detail?: string
  hash?: string
  href?: string
}

export type TrackSnapshot = {
  found: boolean
  complete: boolean
  refunded: boolean
  stages: TrackStage[]
  sent?: { asset: string; amount: string }
  received?: { asset: string; amount: string; estimated?: boolean }
  inbound?: { hash: string; href?: string }
  outbound?: { hash: string; href?: string }
}

type StageFlag = { completed?: boolean; remaining_confirmation_seconds?: number; pending?: boolean }
type Coin = { asset?: string; amount?: string }

type NodeStatus = {
  tx?: { id?: string; chain?: string; coins?: Coin[] }
  stages?: Record<string, StageFlag>
  planned_out_txs?: { chain?: string; to_address?: string; coin?: Coin; refund?: boolean }[]
  out_txs?: { id?: string; chain?: string; coins?: Coin[]; memo?: string }[]
}

function record(value: unknown): NodeStatus | null {
  if (!value || typeof value !== 'object') return null
  return value as NodeStatus
}

const EXPLORER: Record<string, string> = {
  BTC: 'https://blockchair.com/bitcoin/transaction/',
  LTC: 'https://blockchair.com/litecoin/transaction/',
  ETH: 'https://etherscan.io/tx/',
  THOR: 'https://thorchain.net/tx/',
  DOGE: 'https://blockchair.com/dogecoin/transaction/',
  BCH: 'https://blockchair.com/bitcoin-cash/transaction/',
  AVAX: 'https://snowtrace.io/tx/',
  BSC: 'https://bscscan.com/tx/',
  BASE: 'https://basescan.org/tx/',
  GAIA: 'https://www.mintscan.io/cosmos/tx/',
  XMR: 'https://xmrchain.net/tx/'
}

function explorer(chain: string | undefined, hash: string | undefined) {
  if (!chain || !hash) return undefined
  const base = EXPLORER[chain.toUpperCase()]
  return base ? `${base}${hash}` : undefined
}

function coinText(coin?: Coin): { asset: string; amount: string } | undefined {
  if (!coin?.asset) return undefined
  const asset = (coin.asset.split('-')[0] ?? coin.asset).replace('~', '.')
  const raw = Number(coin.amount)
  const amount = Number.isFinite(raw) ? (raw / 1e8).toString() : (coin.amount ?? '')
  return { asset, amount }
}

export function stagesFromNode(nodeInput: unknown): TrackSnapshot {
  const node = record(nodeInput)
  const stages = node?.stages ?? {}
  const observed = stages.inbound_observed?.completed === true
  const confirm = stages.inbound_confirmation_counted
  const finalised = stages.inbound_finalised?.completed === true
  const swapPending = stages.swap_status?.pending === true
  const swapDone = stages.swap_finalised?.completed === true || stages.swap_status?.pending === false
  const signed = stages.outbound_signed?.completed === true
  const outs = node?.out_txs ?? []
  const planned = node?.planned_out_txs ?? []
  const refundMemo = outs.some(out => typeof out.memo === 'string' && out.memo.startsWith('REFUND'))
  const refunded = refundMemo || planned.some(out => out.refund)
  const realId = (id?: string) => (id && !/^0+$/.test(id) ? id : undefined)
  const sentOut = outs.find(out => realId(out.id) && !(typeof out.memo === 'string' && out.memo.startsWith('REFUND')))
  const sentAnyway = outs.find(out => out.coins?.length && !(typeof out.memo === 'string' && out.memo.startsWith('REFUND')))
  const found = Boolean(node?.tx)

  const confirmDetail =
    confirm && !confirm.completed && typeof confirm.remaining_confirmation_seconds === 'number'
      ? `${confirm.remaining_confirmation_seconds}s of confirmations left`
      : undefined

  const list: TrackStage[] = [
    { id: 'observed', state: !found ? 'waiting' : observed ? 'done' : 'active' },
    { id: 'confirmations', state: !observed ? 'waiting' : confirm?.completed ? 'done' : 'active', detail: confirmDetail },
    { id: 'finalised', state: !confirm?.completed ? 'waiting' : finalised ? 'done' : 'active' },
    { id: 'swap', state: !finalised ? 'waiting' : swapDone && !swapPending ? 'done' : 'active', detail: swapPending ? 'Streaming' : undefined },
    { id: 'outbound_signed', state: refunded ? 'refunded' : !swapDone ? 'waiting' : signed || sentOut || sentAnyway ? 'done' : 'active' },
    {
      id: 'outbound_sent',
      state: refunded ? 'refunded' : sentOut || sentAnyway ? 'done' : 'waiting',
      hash: realId(sentOut?.id),
      href: explorer(sentOut?.chain, realId(sentOut?.id))
    }
  ]
  if (refunded) list.push({ id: 'refund', state: 'refunded' })

  const sent = coinText(node?.tx?.coins?.[0])
  const outboundTx = sentOut ?? sentAnyway
  const receivedCoin = outboundTx?.coins?.[0] ?? planned.find(item => !item.refund)?.coin
  const received = coinText(receivedCoin)
  const inboundHash = node?.tx?.id
  const complete = Boolean(outboundTx) && !refunded && list.filter(stage => stage.id !== 'refund').every(stage => stage.state === 'done' || stage.state === 'refunded')

  return {
    found,
    complete,
    refunded,
    stages: list,
    sent,
    received: received ? { ...received, estimated: !outboundTx } : undefined,
    inbound: inboundHash ? { hash: inboundHash, href: explorer(node?.tx?.chain, inboundHash) } : undefined,
    outbound: realId(outboundTx?.id) ? { hash: realId(outboundTx?.id) as string, href: explorer(outboundTx?.chain, realId(outboundTx?.id)) } : undefined
  }
}
