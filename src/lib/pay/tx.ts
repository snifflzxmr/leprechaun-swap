import { verificationNodes } from '@/lib/bazaar/node-bridge'
import { isTxid, type PayPublicTx, type PayTxEcdh, type PayTxOutput } from '@/lib/pay/check-tx-key'
import { upstreamFetch } from '@/lib/upstream'

const TX_TIMEOUT_MS = 12_000

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function asInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value === 'string' && /^-?\d+$/.test(value)) {
    const parsed = Number(value)
    if (Number.isSafeInteger(parsed)) return parsed
  }
  return null
}

function asHex(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const hex = value.trim().toLowerCase()
  return /^[0-9a-f]+$/.test(hex) ? hex : null
}

function parseOutputs(value: unknown): PayTxOutput[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 256) return null
  const outputs: PayTxOutput[] = []
  for (const item of value) {
    const row = asRecord(item)
    if (!row) return null
    const target = asRecord(row.target)
    if (!target) return null
    const tagged = asRecord(target.tagged_key)
    outputs.push({
      amount: typeof row.amount === 'number' || typeof row.amount === 'string' ? row.amount : 0,
      target: tagged
        ? { tagged_key: { key: typeof tagged.key === 'string' ? tagged.key : undefined, view_tag: typeof tagged.view_tag === 'string' ? tagged.view_tag : undefined } }
        : { key: typeof target.key === 'string' ? target.key : undefined }
    })
  }
  return outputs
}

function parseEcdh(value: unknown): PayTxEcdh[] {
  if (!Array.isArray(value)) return []
  return value.map(item => {
    if (typeof item === 'string') return { amount: item }
    const row = asRecord(item)
    return {
      amount: typeof row?.amount === 'string' ? row.amount : undefined,
      mask: typeof row?.mask === 'string' ? row.mask : undefined
    }
  })
}

function parseOutPk(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map(item => (typeof item === 'string' ? item : '')).filter(Boolean)
}

export function publicTxFromNode(txid: string, entry: unknown): PayPublicTx | null {
  const row = asRecord(entry)
  if (!row) return null
  const hash = asHex(row.tx_hash)
  if (hash && hash !== txid) return null
  let decoded: Record<string, unknown> | null = null
  if (typeof row.as_json === 'string') {
    try {
      decoded = asRecord(JSON.parse(row.as_json))
    } catch {
      decoded = null
    }
  } else {
    decoded = asRecord(row.as_json)
  }
  if (!decoded) return null
  const extra = Array.isArray(decoded.extra) ? decoded.extra.filter((item): item is number => typeof item === 'number' && item >= 0 && item <= 255) : null
  const vout = parseOutputs(decoded.vout)
  const version = asInt(decoded.version)
  if (!extra || !vout || version === null) return null
  const rct = asRecord(decoded.rct_signatures)
  const inPool = row.in_pool === true
  const confirmations = inPool ? 0 : (asInt(row.confirmations) ?? 0)
  return {
    txid,
    inPool,
    confirmations: confirmations < 0 ? 0 : confirmations,
    blockHeight: asInt(row.block_height),
    version,
    unlockTime: asInt(decoded.unlock_time) ?? 0,
    extra,
    vout,
    rctType: asInt(rct?.type) ?? 0,
    ecdhInfo: parseEcdh(rct?.ecdhInfo),
    outPk: parseOutPk(rct?.outPk)
  }
}

async function readNode(base: string, txid: string): Promise<PayPublicTx | null> {
  const response = await upstreamFetch(`${base.replace(/\/$/, '')}/get_transactions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ txs_hashes: [txid], decode_as_json: true }),
    signal: AbortSignal.timeout(TX_TIMEOUT_MS)
  })
  if (!response.ok) return null
  const body = asRecord(await response.json().catch(() => null))
  if (!body || body.status !== 'OK' || !Array.isArray(body.txs) || body.txs.length !== 1) return null
  return publicTxFromNode(txid, body.txs[0])
}

export async function loadPublicTx(txid: string): Promise<PayPublicTx | null> {
  const id = txid.trim().toLowerCase()
  if (!isTxid(id)) return null
  const nodes = await verificationNodes()
  for (const node of nodes) {
    try {
      const tx = await readNode(node, id)
      if (tx) return tx
    } catch {
      // Try the next reachable node. The tx id is not logged.
    }
  }
  return null
}
