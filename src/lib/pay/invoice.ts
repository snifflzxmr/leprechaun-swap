import { moneroAddressKind } from '@/lib/monero-address'
import { isTxid, parseTxKeys, picoToXmr, xmrToPico } from '@/lib/pay/check-tx-key'

export const PAY_NOTE_MAX = 80
export const INTEGRATED_PAY_MESSAGE = 'Integrated addresses are not supported. Use a standard address (4…) or a subaddress (8…).'

export type PayDraft = {
  address: string
  amount: string
  note: string
  txid: string
  txKey: string
}

export function emptyDraft(): PayDraft {
  return { address: '', amount: '', note: '', txid: '', txKey: '' }
}

export function payAddressError(address: string): string | null {
  const kind = moneroAddressKind(address)
  if (kind === 'standard' || kind === 'subaddress') return null
  if (kind === 'integrated') return INTEGRATED_PAY_MESSAGE
  return 'Invalid Monero address.'
}

export function payAmountError(amount: string): string | null {
  const value = amount.trim()
  if (!value) return null
  if (xmrToPico(value) === null) return 'Enter an amount in XMR with up to 12 decimal places.'
  if (xmrToPico(value) === 0n) return 'Enter an amount greater than zero, or leave the amount blank.'
  return null
}

export function payNote(note: string): string {
  return note.replace(/\s+/g, ' ').trim().slice(0, PAY_NOTE_MAX)
}

export function paymentUri(address: string, amount: string, note: string): string {
  const params = new URLSearchParams()
  const pico = amount.trim() ? xmrToPico(amount) : null
  if (pico !== null) params.set('tx_amount', picoToXmr(pico))
  const description = payNote(note)
  if (description) params.set('tx_description', description)
  const query = params.toString()
  return query ? `monero:${address.trim()}?${query}` : `monero:${address.trim()}`
}

export function encodePayFragment(draft: PayDraft): string {
  const params = new URLSearchParams()
  if (draft.address.trim()) params.set('a', draft.address.trim())
  if (draft.amount.trim()) params.set('x', draft.amount.trim())
  const note = payNote(draft.note)
  if (note) params.set('n', note)
  if (draft.txid.trim()) params.set('t', draft.txid.trim().toLowerCase())
  if (draft.txKey.trim()) params.set('k', draft.txKey.trim().toLowerCase().replace(/\s+/g, ''))
  return params.toString()
}

export function decodePayFragment(fragment: string): PayDraft {
  const raw = fragment.startsWith('#') ? fragment.slice(1) : fragment
  const params = new URLSearchParams(raw)
  return {
    address: (params.get('a') ?? '').trim(),
    amount: (params.get('x') ?? '').trim(),
    note: payNote(params.get('n') ?? ''),
    txid: (params.get('t') ?? '').trim().toLowerCase(),
    txKey: (params.get('k') ?? '').trim().toLowerCase()
  }
}

export function invoiceReady(draft: PayDraft): boolean {
  return payAddressError(draft.address) === null && payAmountError(draft.amount) === null
}

export function proofReady(draft: PayDraft): boolean {
  return payAddressError(draft.address) === null && isTxid(draft.txid) && parseTxKeys(draft.txKey) !== null
}

export function paymentCovers(receivedPico: bigint, requested: string): boolean {
  if (receivedPico <= 0n) return false
  const want = requested.trim() ? xmrToPico(requested) : 0n
  if (want === null) return false
  return receivedPico >= want
}
