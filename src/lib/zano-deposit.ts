// Official Zano payment link, from docs.zano.org/docs/use/deeplinks:
// zano:action=send&address=<address>&amount=<human amount>
// The amount is coins, not the 1e12 base unit. A deposit payment id, when the
// exchange returns one, is shown beside the code. It is not folded into this
// link: the documented parameters are the address and the amount.

export function zanoPaymentUri(address: string, amount: string): string {
  const target = address.trim()
  const value = amount.trim()
  return `zano:action=send&address=${target}&amount=${encodeURIComponent(value)}`
}
