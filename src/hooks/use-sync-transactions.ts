import { useQueries } from '@tanstack/react-query'
import { getChainConfig } from '@tcswap/core'
import { AxiosError } from 'axios'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { getTrack } from '@/lib/api'
import { chainTxId, privatePollResult } from '@/lib/kyc-rip-map'
import { isPrivateProvider } from '@/lib/private-provider'
import { isXmrChain } from '@/lib/xmr'
import { isZanoChain } from '@/lib/zano'
import { getTransferStatus, transferDropWindow } from '@/lib/transfer-status'
import { SendTransaction, TxStatus, usePendingTransactions, useSetTransactionDetails, useSetTransactionStatus } from '@/store/transaction-store'

// A send still unseen past its drop window becomes 'unknown' - but only after this many inconclusive
// lookups, at most one per poll interval, so a single erroring or lagging node can't freeze a
// confirmed send. Refocus and remount refetches don't count extra.
const luckyToasted = new Set<string>()
const SEND_POLL_MS = 15_000
const LAPSED_MISSES_BEFORE_UNKNOWN = 8
const lapsedMisses = new Map<string, { count: number; at: number }>()

const syncSend = async (tx: SendTransaction, setStatus: (uid: string, status: TxStatus) => void) => {
  if (typeof tx.hash !== 'string' || !tx.hash) {
    setStatus(tx.uid, 'broadcast')
    return null
  }

  const lookup = await getTransferStatus(tx.assetFrom.chain, tx.hash).then(
    status => ({ status, error: undefined }),
    (error: unknown) => ({ status: 'pending' as const, error })
  )
  const isLapsed = Date.now() - new Date(tx.timestamp).getTime() > transferDropWindow(tx.assetFrom.chain)

  if (lookup.status === 'completed' || lookup.status === 'failed') {
    lapsedMisses.delete(tx.uid)
    setStatus(tx.uid, lookup.status)
  } else if (lookup.status === 'unsupported') {
    setStatus(tx.uid, 'broadcast')
  } else if (isLapsed) {
    const now = Date.now()
    const last = lapsedMisses.get(tx.uid)
    // A little slack, so a poll that lands just early still counts.
    const misses = !last ? 1 : now - last.at >= SEND_POLL_MS - 1_000 ? last.count + 1 : last.count
    if (misses !== last?.count) lapsedMisses.set(tx.uid, { count: misses, at: now })
    if (misses >= LAPSED_MISSES_BEFORE_UNKNOWN) {
      lapsedMisses.delete(tx.uid)
      setStatus(tx.uid, 'unknown')
    }
  }

  if (lookup.error) throw lookup.error
  return lookup.status
}

export const useSyncTransactions = () => {
  const t = useTranslations('swap')
  const pendingTransactions = usePendingTransactions()
  const setTransactionDetails = useSetTransactionDetails()
  const setTransactionStatus = useSetTransactionStatus()

  const queries = pendingTransactions.map(tx => {
    return {
      queryKey: ['transaction', tx.uid],
      // Sends and private orders poll slower. A private order is checked no faster than every 15 seconds.
      refetchInterval: tx.kind === 'send' || isPrivateProvider(tx.provider) ? SEND_POLL_MS : 5_000,
      // syncSend counts failed lookups itself.
      ...(tx.kind === 'send' && { retry: false }),
      refetchIntervalInBackground: false,
      queryFn: () => {
        if (tx.kind === 'send') return syncSend(tx, setTransactionStatus)

        // A deposit channel the provider has not seen a deposit into: once its window closes there
        // is nothing to track. A private order reports EXPIRED itself, so the local clock must not
        // stop the polling that would deliver that status.
        const isUnpaidChannel = !!tx.qrCodeData && !tx.hash && tx.status === 'not_started'
        const isLapsed = !tx.expiration || tx.expiration < new Date().getTime() / 1000
        const providerTracksExpiry = isPrivateProvider(tx.provider)

        if (isUnpaidChannel && isLapsed && !providerTracksExpiry) {
          setTransactionStatus(tx.uid, 'expired')
          return null
        }

        if (isPrivateProvider(tx.provider) && tx.providerSwapId) {
          return fetch('/api/private/status', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: tx.providerSwapId, engine: tx.providerEngine, secret: tx.providerSwapSecret })
          })
            .then(async response => {
              const data = (await response.json().catch(() => null)) as { error?: string } | null
              // A failed or missing status check is not a deposit. Leave the address and QR up.
              if (!response.ok) throw new Error(data?.error || 'status')
              const decision = privatePollResult({ ok: true, body: data })
              if (!decision.apply) return null
              const hash = decision.hash || chainTxId(tx.hash)
              const becameComplete = decision.status === 'completed' && tx.status !== 'completed'
              setTransactionDetails(tx.uid, { ...(data ?? {}), status: decision.status, hash, depositSeen: decision.depositSeen })
              if (becameComplete && !luckyToasted.has(tx.uid)) {
                luckyToasted.add(tx.uid)
                toast.success(t('toast.luckySwap'))
              }
              return data
            })
        }

        return getTrack({
          provider: tx.provider,
          hash: tx.hash,
          chainId: isXmrChain(tx.assetFrom.chain) ? 'xmr' : isZanoChain(tx.assetFrom.chain) ? 'zano' : getChainConfig(tx.assetFrom.chain).chainId,
          fromAsset: tx.assetFrom.identifier,
          fromAddress: tx.addressFrom,
          fromAmount: tx.amountFrom,
          toAsset: tx.assetTo.identifier,
          toAddress: tx.addressTo,
          toAmount: tx.amountTo,
          depositAddress: tx.addressDeposit,
          providerSwapId: tx.providerSwapId
        })
          .then(data => {
            const becameComplete = data?.status === 'completed' && tx.status !== 'completed' && tx.kind !== 'send'
            setTransactionDetails(tx.uid, data)
            if (becameComplete && !luckyToasted.has(tx.uid)) {
              luckyToasted.add(tx.uid)
              toast.success(t('toast.luckySwap'))
            }
            return data
          })
          .catch(error => {
            if (error instanceof AxiosError && error.response?.data?.error === 'txLogsParsingError') {
              setTransactionStatus(tx.uid, 'unknown')
              return null
            }

            // The provider no longer knows the swap and never saw a deposit before the window
            // closed: a lapsed order, not one to keep polling forever. A 404 is "not found" only.
            if (error instanceof AxiosError && error.response?.status === 404 && isUnpaidChannel && isLapsed) {
              setTransactionStatus(tx.uid, 'expired')
              return null
            }

            throw error
          })
      }
    }
  })

  useQueries({ queries })
}
