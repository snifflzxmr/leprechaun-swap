// A quote is only safe to sign when the address the protocol will pay (and the
// refund address, when the quote names one) is the address the user submitted.
// EVM, bech32, and cashaddr addresses compare case-insensitively. Base58
// addresses (Solana, Tron, legacy Bitcoin, XRP) compare exactly: a case change
// is a different address.

const BECH32_HRPS = new Set([
  'bc',
  'tb',
  'bcrt',
  'ltc',
  'tltc',
  'thor',
  'tthor',
  'sthor',
  'maya',
  'tmaya',
  'cosmos',
  'osmo',
  'noble',
  'kujira',
  'terra',
  'inj',
  'juno',
  'stars',
  'axelar',
  'secret',
  'celestia',
  'neutron'
])

const BECH32_DATA = /^[02-9ac-hj-np-z]+$/

export type QuoteAddressFields = {
  destinationAddress?: string
  refundAddress?: string
  memo?: string
  submittedDestination?: string
  submittedRefund?: string
}

export type QuoteAddressMismatch = 'destination' | 'refund'

function cashAddrPayload(address: string): string | undefined {
  const match = /^(?:bitcoincash|bchtest|bchreg):([qp][a-z0-9]+)$/i.exec(address.trim())
  return match?.[1]
}

function isHexAddress(address: string): boolean {
  // EVM addresses, and NEAR implicit accounts (64 hex chars, no 0x prefix).
  return /^0x[0-9a-fA-F]{40,64}$/i.test(address) || /^[0-9a-fA-F]{64}$/.test(address)
}

function isKnownBech32(address: string): boolean {
  const lower = address.toLowerCase()
  const splitAt = lower.indexOf('1')
  if (splitAt < 2 || splitAt !== lower.lastIndexOf('1')) return false
  const hrp = lower.slice(0, splitAt)
  const data = lower.slice(splitAt + 1)
  return BECH32_HRPS.has(hrp) && data.length >= 6 && BECH32_DATA.test(data)
}

function comparable(address: string): { value: string; fold: boolean } {
  const trimmed = address.trim()
  const cash = cashAddrPayload(trimmed)
  if (cash) return { value: cash, fold: true }
  if (isHexAddress(trimmed) || isKnownBech32(trimmed)) return { value: trimmed, fold: true }
  return { value: trimmed, fold: false }
}

export function addressesMatch(expected: string, actual: string): boolean {
  const left = comparable(expected)
  const right = comparable(actual)
  if (!left.value || !right.value) return false
  if (left.fold || right.fold) return left.value.toLowerCase() === right.value.toLowerCase()
  return left.value === right.value
}

// THORChain and Maya put the payout address in the third memo field
// (`=:ASSET:ADDRESS:...`, including the limit-order `=<:` form). Other memos,
// such as a Houdini deposit tag, are not addresses and are left alone.
function memoAddressField(memo: string | undefined): string | undefined {
  if (!memo) return undefined
  const trimmed = memo.trim()
  if (!/^(?:=|<=|=<|<|>|SWAP):/i.test(trimmed)) return undefined
  return trimmed.split(':')[2]?.trim()
}

export function thorMemoDestination(memo: string | undefined): string | undefined {
  const field = memoAddressField(memo)
  if (!field) return undefined
  // A refund address sits after `/` in the same field (`DEST/REFUND`). The payout is the first part.
  const destination = field.split('/')[0]?.trim() ?? ''
  if (destination.length < 8) return undefined
  return destination
}

/** Refund address embedded as `DEST/REFUND` in a swap memo. Absent when the sender is the refund. */
export function thorMemoRefund(memo: string | undefined): string | undefined {
  const field = memoAddressField(memo)
  const refund = field?.split('/')[1]?.trim()
  if (!refund || refund.length < 8 || refund.includes('/')) return undefined
  return refund
}

export function quoteAddressMismatch(quote: QuoteAddressFields): QuoteAddressMismatch | null {
  const expectedDestination = quote.submittedDestination?.trim()
  if (expectedDestination) {
    const quotedDestination = quote.destinationAddress?.trim()
    const memoDestination = thorMemoDestination(quote.memo)
    const sawDestination = Boolean(quotedDestination || memoDestination)
    if (!sawDestination) return 'destination'
    if (quotedDestination && !addressesMatch(expectedDestination, quotedDestination)) return 'destination'
    if (memoDestination && !addressesMatch(expectedDestination, memoDestination)) return 'destination'
  }

  const quotedRefund = quote.refundAddress?.trim()
  if (quotedRefund) {
    const expectedRefund = quote.submittedRefund?.trim() ?? ''
    if (!addressesMatch(expectedRefund, quotedRefund)) return 'refund'
  }

  return null
}
