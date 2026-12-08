import { normalizeLookupInput } from '@/lib/swap-status-model'
import type { RescueHint } from '@/lib/rescue/types'

export type RescueInput = { ok: true; hint: RescueHint } | { ok: false; reason: 'secret' | 'empty' | 'invalid' }

const LIMITS: Record<string, number> = {
  hash: 300,
  destination: 200,
  memo: 300,
  asset: 120,
  amount: 40
}

// A 12–24 word lowercase phrase, a wallet import format, or an extended
// private key. A 64-character hex string is a transaction hash, so it is not
// treated as a key.
function looksLikeSecret(value: string): boolean {
  const trimmed = value.trim()
  const words = trimmed.split(/\s+/).filter(Boolean)
  const phraseLength = words.length === 12 || words.length === 15 || words.length === 18 || words.length === 21 || words.length === 24
  if (phraseLength && words.every(word => /^[a-z]+$/.test(word))) return true
  if (/^[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(trimmed)) return true
  if (/^xprv[1-9A-HJ-NP-Za-km-z]{20,}/.test(trimmed)) return true
  return false
}

function text(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, max)
}

function flag(value: unknown): boolean {
  return value === true || value === 'true' || value === 'on' || value === '1'
}

export function parseRescueInput(body: unknown): RescueInput {
  const record = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {}
  const raw = {
    hash: text(record.hash, LIMITS.hash),
    destination: text(record.destination, LIMITS.destination),
    memo: text(record.memo, LIMITS.memo),
    asset: text(record.asset, LIMITS.asset),
    amount: text(record.amount, LIMITS.amount)
  }
  for (const value of Object.values(raw)) {
    if (value && looksLikeSecret(value)) return { ok: false, reason: 'secret' }
  }

  let hash: string | undefined
  if (raw.hash) {
    const parsed = normalizeLookupInput(raw.hash)
    if (parsed.kind !== 'tx') return { ok: false, reason: 'invalid' }
    hash = parsed.hash
  }

  const hint: RescueHint = {
    hash,
    destination: raw.destination || undefined,
    memo: raw.memo || undefined,
    asset: raw.asset || undefined,
    amount: raw.amount || undefined,
    sentFromExchange: flag(record.sentFromExchange),
    evmReverted: flag(record.evmReverted),
    noMemo: flag(record.noMemo)
  }
  if (!hint.hash && !hint.destination && !hint.memo && !hint.asset && !hint.amount && !hint.noMemo && !hint.evmReverted) {
    return { ok: false, reason: 'empty' }
  }
  return { ok: true, hint }
}
