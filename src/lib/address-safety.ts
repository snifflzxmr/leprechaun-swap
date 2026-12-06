// Client-side address display and chain matching. Nothing here sends the address anywhere.

export type AddressParts = { head: string; mid: string; tail: string }

/** First and last 4–6 characters, for the readout under an address field. */
export function emphasizeAddress(address: string): AddressParts | null {
  const value = address.trim()
  if (value.length < 12) return null
  const edge = value.length >= 20 ? 6 : 4
  if (value.length <= edge * 2) return null
  return { head: value.slice(0, edge), mid: value.slice(edge, -edge), tail: value.slice(-edge) }
}

/**
 * A chain the address matches that is not the one the field is for.
 * `EVM` means it matches an EVM chain and the field is not one of those.
 * Returns null when it matches the expected chain, or when nothing matched.
 */
export function foreignChain(matches: readonly string[], expected: string, evmChains: readonly string[]): string | null {
  if (!expected || matches.includes(expected)) return null
  const evm = new Set(evmChains)
  const specific = matches.filter(chain => !evm.has(chain))
  if (specific.length >= 1) return specific[0]
  if (matches.length > 0) return 'EVM'
  return null
}
