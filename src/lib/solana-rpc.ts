// JSON-RPC methods the Solana toolbox actually issues through @solana/web3.js
// (@tcswap/toolboxes solana toolbox):
//   getBalance
//   getParsedTokenAccountsByOwner -> getTokenAccountsByOwner
//   getFeeForMessage
//   getLatestBlockhash
//   sendRawTransaction -> sendTransaction
//   @solana/spl-token getAccount -> getAccountInfo
//   SendTransactionError.getLogs -> getTransaction
// Anything else is refused so this proxy cannot be used as an open relay.
const SOLANA_RPC_METHODS = new Set([
  'getAccountInfo',
  'getBalance',
  'getFeeForMessage',
  'getLatestBlockhash',
  'getTokenAccountsByOwner',
  'getTransaction',
  'sendTransaction'
])

export function isAllowedSolanaRpc(payload: unknown): boolean {
  if (Array.isArray(payload)) return payload.length > 0 && payload.every(isAllowedSolanaRpc)
  if (!payload || typeof payload !== 'object') return false

  const method = (payload as { method?: unknown }).method
  return typeof method === 'string' && SOLANA_RPC_METHODS.has(method)
}
