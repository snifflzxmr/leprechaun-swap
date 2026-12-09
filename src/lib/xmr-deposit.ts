// Monero has no memo field a swap can use. THORChain's design for that chain is
// a reference memo: the full swap memo (destination, refund, limit, affiliate)
// is registered on THORChain, and the inbound XMR payment carries the reference
// as the trailing digits of the amount. Integrated addresses and payment IDs
// are not how this deposit is labelled. The screen therefore shows the vault
// and the exact amount, and does not ask the sender to attach a memo.

export type XmrDeposit = {
  address: string
  amount: string
  uri: string
  memo: null
  note: string
}

export const XMR_DEPOSITS_PAUSED = 'Monero deposits are paused while reference memos are halted.'

export const XMR_REFUND_HINT = 'Monero hides the sender. A refund address on this chain is required, or a failed swap cannot be returned.'

export function xmrSendDescription(amount: string, ticker: string): string {
  return `Send exactly ${amount} ${ticker} to the vault below from a self-custody wallet. Monero has no memo field. The reference that matches this swap is the exact amount.`
}

export function xmrDepositNote(blocks?: number): string {
  if (blocks && blocks > 0) {
    return `Monero has no memo field. Send the exact amount — the reference is in the amount. THORChain waits for about ${blocks} confirmations before the swap starts.`
  }
  return 'Monero has no memo field. Send the exact amount — the reference is in the amount. Monero confirmations take longer than most chains.'
}

/** monero: URI for the vault payment. The amount is human XMR, not piconero. */
export function moneroPaymentUri(address: string, amount: string): string {
  return `monero:${address}?tx_amount=${encodeURIComponent(amount)}`
}

export function xmrDeposit(address: string, amount: string, blocks?: number): XmrDeposit | null {
  const vault = address.trim()
  const value = amount.trim()
  if (!vault || !value) return null
  return {
    address: vault,
    amount: value,
    uri: moneroPaymentUri(vault, value),
    memo: null,
    note: xmrDepositNote(blocks)
  }
}
