import { haltedTradingMessage, isHaltedQuoteMessage, quoteFailureMessage } from '@/lib/halted-quote'

// `sourceChain` names the chain the user is spending from, so a fee error can say which
// network's fee is short instead of a bare "the network fee".
export const translateError = (message: string, sourceChain?: string): string => {
  if (isHaltedQuoteMessage(message)) {
    if (message.includes('temporarily paused trading') || message.includes('is temporarily halted')) return message
    return haltedTradingMessage()
  }

  if (
    message.includes('failed to simulate swap') &&
    message.includes('fail to add outbound tx') &&
    message.includes('not enough asset to pay for fees')
  ) {
    return 'Insufficient asset returned to pay for outbound fee'
  }

  if (message.includes('prepare outbound tx not successful') && message.includes('not enough asset to pay for fees'))
    return 'Insufficient withdrawal to pay for outbound fee'

  if (message.includes('failed to simulate swap: failed to simulate handler') && message.includes('insufficient funds')) return 'Invalid swap'

  if (message.includes('spendable balance') && message.includes('is smaller than') && message.includes('insufficient funds')) {
    return 'Insufficient funds'
  }

  // The wallet's UTXOs could not fund the amount plus the source-chain transaction fee. The
  // toolbox spends unconfirmed coins too, so waiting for confirmations would not change this -
  // only a smaller amount leaves room for the fee.
  if (message.includes('toolbox_utxo_insufficient_balance')) {
    // The SDK embeds what the UTXO source returned. A swap only starts with a balance on
    // display, so zero UTXOs means the source answered with nothing (rate-limited or
    // truncated), not that the wallet is empty - don't blame the user's funds for it.
    if (message.includes('"utxoCount":0')) return 'Could not load wallet UTXOs. Try again shortly'
    return sourceChain
      ? `Not enough ${sourceChain} to cover the amount plus the ${sourceChain} network fee. Lower the amount to leave room for the fee`
      : 'Not enough balance to cover the amount plus the network fee. Lower the amount to leave room for the fee'
  }

  // The UTXO data providers (Blockchair, then Esplora for BTC/LTC) could not be reached.
  if (message.includes('toolbox_utxo_api_error')) return 'Could not load wallet UTXOs. Try again shortly'

  // The EVM RPC could not answer getFeeData (hardware wallets estimate fees against the public RPCs).
  if (message.includes('toolbox_evm_gas_estimation_error') || message.includes('toolbox_evm_no_fee_data')) {
    return 'Could not fetch current network fees. Try again shortly'
  }

  // eth_estimateGas failed or reverted; the SDK wraps any deposit error mentioning "gas" in
  // core_transaction_deposit_gas_error, so a revert reason, when present, says more than generic copy.
  if (message.includes('toolbox_evm_error_estimating_gas_limit') || message.includes('core_transaction_deposit_gas_error')) {
    const reverted = message.match(/execution reverted: "([^"]+)"/)
    return reverted ? reverted[0] : 'Could not estimate the transaction fee. Try again shortly'
  }

  if (message.includes('swap Source and Target cannot be the same')) return 'Source and Target cannot be the same'

  if (message.includes('user rejected action')) return 'Transaction Cancelled'

  if (message.includes('insufficient funds') || message.includes('missing revert data')) return 'Insufficient Funds'

  if (message.includes(`Invalid \\\"to\\\" address.`)) return `Invalid \"to\" address`

  if (message.includes('account sequence mismatch')) return 'Pending Transaction. Try again shortly'

  if (message.includes('outbound amount does not meet requirements')) {
    return 'Insufficient return amount'
  }

  if (message.includes('failed to simulate swap: emit asset')) {
    return 'Slippage tolerance exceeded'
  }
  if (message.includes('amount cannot be zero')) return 'Amount cannot be zero'
  if (message.includes('Invalid Tick Size')) return 'Invalid Price'
  if (message.includes('Swap contract not found')) return 'Missing Configuration in Entry Adapter'
  if (/Insufficient ?Return expected/.test(message)) {
    return 'Insufficient on-chain liquidity for one of the underlying assets. Try increasing the slippage tolerance.'
  }

  const evmErr = message.match(/execution reverted: "([^"]+)"/)
  if (evmErr) return evmErr[0]

  return message
}

// Wallet errors reach us as a wall of serialised RPC payload - ethers inlines the whole request in
// the message - so only a message short enough to read is shown, and the rest falls back to generic
// copy. translateError runs first because it turns the known ones (a rejected signature, insufficient
// funds) into exactly that kind of short message. The cap sits above the longest sentence
// translateError produces and far below a serialised payload, so it separates the two cleanly.
const MAX_READABLE_LENGTH = 160

export const readableError = (error: unknown, fallback: string, sourceChain?: string): string => {
  const message = translateError((error as { message?: string })?.message || '', sourceChain)

  return message.length > 0 && message.length <= MAX_READABLE_LENGTH ? message : fallback
}

// A halted chain reports it in prose, e.g. "failed to simulate swap: trading is halted, can't
// process swap", so the wording is all the aggregator gives us to go on.
export const isTradingHaltedError = (message: string): boolean => isHaltedQuoteMessage(message)

function quoteErrorPayload(error: unknown): unknown {
  const cause = (error as { cause?: { errorData?: unknown; message?: unknown } })?.cause
  if (cause?.errorData) return cause.errorData
  if (cause && typeof cause === 'object') return cause
  return undefined
}

export const resolveQuoteError = (error: unknown): Error => {
  const data = quoteErrorPayload(error)
  if (data) {
    const resolved = quoteFailureMessage(data)
    if (resolved && resolved !== 'No route is available for this pair right now.') return new Error(resolved)
  }

  const message = (error as { message?: string })?.message || ''
  if (isHaltedQuoteMessage(message)) {
    return new Error(message.includes('temporarily paused trading') ? message : haltedTradingMessage())
  }
  if (message.startsWith('api_v2_server_error')) {
    const causeMessage = (error as { cause?: { message?: unknown } })?.cause?.message
    if (typeof causeMessage === 'string' && causeMessage.trim()) return new Error(causeMessage)
  }

  return error as Error
}
