import { ProviderName } from '@tcswap/helpers'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useShallow } from 'zustand/react/shallow'
import { Asset } from '@/components/swap/asset'
import { privateDepositDetected } from '@/lib/kyc-rip-map'
import { isPrivateProvider } from '@/lib/private-provider'

// 'broadcast': a send history cannot confirm on its chain - known to be submitted, nothing more.
export type TxStatus = 'not_started' | 'pending' | 'swapping' | 'completed' | 'failed' | 'expired' | 'refunded' | 'unknown' | 'broadcast'

interface BaseTransaction {
  uid: string
  chainId: string
  hash?: string
  timestamp: Date
  estimatedTime?: number
  assetFrom: Asset
  assetTo: Asset
  amountFrom: string
  amountTo: string
  addressFrom?: string
  addressTo: string
  addressDeposit?: string
  status: TxStatus
  details?: any
  qrCodeData?: string
  // A memo/tag the deposit must carry (a provider's deposit tag), shown with the QR code.
  depositMemo?: string
  expiration?: number
  limitSwapMemo?: string
  limitPrice?: string
  // The provider's own id for the swap, when it tracks by one instead of by hash.
  providerSwapId?: string
  providerEngine?: string
  // Lets this device read the order back. It is not sent anywhere except that lookup.
  providerSwapSecret?: string
  // Per-unit USD rates saved with an older order. History prefers these when a pool price is missing.
  usdRateFrom?: string
  usdRateTo?: string
}

export interface SwapTransaction extends BaseTransaction {
  kind?: undefined
  provider: ProviderName
}

// A plain transfer from the Send dialog, confirmed against its own chain (src/lib/transfer-status.ts).
export interface SendTransaction extends BaseTransaction {
  kind: 'send'
  provider?: undefined
}

export type Transaction = SwapTransaction | SendTransaction

interface TransactionStore {
  transactions: Transaction[]
  // When false, new swaps are not written and the list is emptied. The flag itself stays on this device.
  historyEnabled: boolean
  setHistoryEnabled: (on: boolean) => void
  clearHistory: () => void
  setTransaction: (tx: Transaction) => void
  setTransactionDetails: (uid: string, data: any) => void
  setTransactionStatus: (uid: string, status: TxStatus) => void
}

export const transactionStore = create<TransactionStore>()(
  persist(
    set => ({
      transactions: [],
      historyEnabled: true,

      setHistoryEnabled: on => {
        set(state => ({ historyEnabled: on, transactions: on ? state.transactions : [] }))
      },

      clearHistory: () => {
        set({ transactions: [] })
      },

      setTransaction: transaction => {
        set(state => {
          if (state.historyEnabled === false) return state
          const exists = state.transactions.find(d => d.uid === transaction.uid)
          if (exists) return state

          return {
            transactions: [...state.transactions, transaction],
            showPendingAlert: true
          }
        })
      },

      setTransactionDetails: (uid, data: any) => {
        set(state => {
          return {
            transactions: state.transactions.map(item => {
              if (item.uid !== uid) {
                return item
              }

              const tx = {
                ...item,
                status: data.status,
                hash: data.hash,
                addressFrom: data.fromAddress,
                details: data
              }

              if (data.status === 'completed') {
                tx.amountFrom = data.fromAmount
                tx.amountTo = data.toAmount
              }

              return tx
            })
          }
        })
      },

      setTransactionStatus: (uid, status) => {
        set(state => {
          return {
            transactions: state.transactions.map(item => {
              if (item.uid !== uid) {
                return item
              }

              return {
                ...item,
                status: status
              }
            })
          }
        })
      }
    }),
    {
      name: 'tc-transactions',
      version: 1
    }
  )
)

const sortedTransactions = (state: TransactionStore) =>
  state.transactions.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())

export const useSetTransaction = () => transactionStore(state => state.setTransaction)
export const useSetTransactionDetails = () => transactionStore(state => state.setTransactionDetails)
export const useSetTransactionStatus = () => transactionStore(state => state.setTransactionStatus)
export const useHistoryEnabled = () => transactionStore(state => state.historyEnabled !== false)
export const useSetHistoryEnabled = () => transactionStore(state => state.setHistoryEnabled)
export const useClearHistory = () => transactionStore(state => state.clearHistory)
export const useTransactions = () => transactionStore(sortedTransactions)
export const useHasTransactions = () => transactionStore(state => state.transactions.length > 0)
export const useTransaction = (uid?: string) => transactionStore(state => (uid ? state.transactions.find(tx => tx.uid === uid) : undefined))

export const isTxPending = (status: string) => status === 'not_started' || status === 'swapping' || status === 'pending'
export const isTxTerminal = (status: string) => status === 'completed' || status === 'failed' || status === 'expired' || status === 'refunded'
// A memoless tracker has seen the deposit into a channel: it has a hash, or the swap moved past waiting.
// A private order does not use that rule. Its `pending` means kyc.rip said CONFIRMING, and a hash,
// amount, or memo filled in at creation is not a payment. Unknown and failed statuses keep the deposit step.
const DEPOSIT_SEEN_STATUSES: TxStatus[] = ['pending', 'swapping', 'completed', 'failed', 'refunded']
export const hasDepositArrived = (tx: Transaction) => {
  if (tx.kind !== 'send' && isPrivateProvider(tx.provider)) return privateDepositDetected(tx.status)
  return !!tx.hash || DEPOSIT_SEEN_STATUSES.includes(tx.status)
}

// Sends never get tracker details, so they are only polled while pending.
const isTxSyncable = (tx: Transaction) => isTxPending(tx.status) || (tx.kind !== 'send' && !tx.details && !isTxTerminal(tx.status))

export const usePendingTransactions = () => transactionStore(useShallow(state => state.transactions.filter(isTxSyncable)))
