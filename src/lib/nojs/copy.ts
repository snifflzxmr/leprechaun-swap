// English copy taken from the swap flow (src/i18n/messages/en.json). The no-JS
// pages are server-rendered and do not read the locale cookie, so they stay in
// this wording rather than opening a second translation pass.

export const SEND_EXACT =
  'I understand that I must send exactly the specified amount from a self-custody wallet. I understand that sending from a smart contract wallet, exchange address, delegated address, or an EIP 7702 wallet, will result in'

export const LOSS_OF_FUNDS = 'loss of funds.'

export const LTC_MWEB = 'I understand that using an LTC MWEB address will result in'

export const HIGH_IMPACT =
  'I understand the price impact is in addition to the slippage tolerance. I accept the high price impact on this swap'

export const MEMO_REQUIRED = 'Memo (required)'

export const EXPIRES_IN = 'Expires in'

export const EXPIRED_TITLE = 'Deposit window expired'

export const EXPIRED_BODY = 'Do not send funds to this address. Start a new swap to get fresh deposit details.'

export const DESTINATION_MISMATCH = "This quote's destination does not match the address you entered. The swap was stopped."

export const REFUND_MISMATCH = "This quote's refund address does not match the address you entered. The swap was stopped."

export const TAPROOT = 'Maya Protocol does not support Taproot addresses'

export const FEES_INCLUDED = "These fees are already included in the rate — you don't pay them separately."

export const INVALID_ADDRESS = 'Invalid {chain} address'
