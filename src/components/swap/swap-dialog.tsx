import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AssetValue, Chain, FeeOption, getChainConfig, USwapNumber } from '@tcswap/core'
import { ProviderName } from '@tcswap/helpers'
import { QuoteResponseRoute } from '@tcswap/helpers/api'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Credenza, CredenzaContent } from '@/components/ui/credenza'
import { SwapConfirm } from '@/components/swap/swap-confirm'
import { SwapError } from '@/components/swap/swap-error'
import { SwapRecipient } from '@/components/swap/swap-recipient'
import { SwapAddressWarning } from '@/components/swap/swap-address-warning'
import { GenericButton } from '@/components/generic-button'
import { useBalance } from '@/hooks/use-balance'
import { useSwapRates } from '@/hooks/use-rates'
import { useAssetFrom, useAssetTo, useSwap } from '@/hooks/use-swap'
import { useSelectedAccount } from '@/hooks/use-wallets'
import { readableError } from '@/lib/errors'
import { isPrivateProvider, privateMeta } from '@/lib/private-provider'
import { quoteAddressMismatch } from '@/lib/quote-address'
import { resolvePriceImpact } from '@/lib/swap-helpers'
import { generateId } from '@/lib/utils'
import { loadUSwap } from '@/lib/load-uswap'
import { useIsLimitSwap, useLimitSwapBuyAmount } from '@/store/limit-swap-store'
import { useReplacementOrderStore, useSetReplacementOrder } from '@/store/replacement-order-store'
import { useSetTransaction } from '@/store/transaction-store'

interface SwapDialogProps {
  provider: ProviderName
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

export const SwapDialog = ({ provider, isOpen, onOpenChange }: SwapDialogProps) => {
  const t = useTranslations('swap')
  const selectedAccount = useSelectedAccount()
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const { valueFrom, setAmountFrom } = useSwap()
  const { refetch: refetchBalance } = useBalance()
  const [submitting, setSubmitting] = useState(false)
  const setTransaction = useSetTransaction()
  const setReplacementOrder = useSetReplacementOrder()
  const isLimitSwap = useIsLimitSwap()
  const limitSwapBuyAmount = useLimitSwapBuyAmount()
  const { rateFrom, rateTo } = useSwapRates()

  // A replacement order gets exactly one confirm screen: placed or dismissed, it is not offered again.
  useEffect(() => {
    return () => {
      if (useReplacementOrderStore.getState().replacement?.consumed) setReplacementOrder(undefined)
    }
  }, [setReplacementOrder])

  const [quote, setQuote] = useState<QuoteResponseRoute | undefined>(undefined)
  const [highPriceImpactAccepted, setHighPriceImpactAccepted] = useState(false)

  const priceImpact = resolvePriceImpact(quote, rateFrom, rateTo)
  const requiresHighPriceImpactAcceptance = !isLimitSwap && !!priceImpact && priceImpact.gt(2)
  const addressProblem = quote ? quoteAddressMismatch(quote) : null
  const confirmBlocked = (requiresHighPriceImpactAcceptance && !highPriceImpactAccepted) || !!addressProblem

  const onConfirm = () => {
    if (!quote || !assetFrom || !assetTo || quoteAddressMismatch(quote)) return

    setSubmitting(true)

    const broadcast = loadUSwap().then(uSwap => {
      // THORchain returns `route.expiration` as an absolute Unix timestamp (seconds),
      // but the TRON toolbox passes it straight to `tronWeb.extendExpiration(tx, seconds)`
      // which expects an *extension in seconds* (chain max ~24h). The huge value yields
      // an expiration ~56 years in the future: the fullnode accepts the broadcast and
      // returns a txid, but consensus silently drops the tx. THORchain TRON deposits
      // are plain TRC20 transfers with no on-chain expiry, so dropping the field is safe.
      const route = assetFrom.chain === Chain.Tron && quote.expiration ? ({ ...quote, expiration: undefined } as QuoteResponseRoute) : quote
      const info = privateMeta(quote)
      const privately = isPrivateProvider(provider)

      return (
        privately
          ? (async () => {
              if (!selectedAccount || !quote.inboundAddress || !info?.tradeId) throw new Error(t('error.privateOrderFailed'))
              const wallet = uSwap.getWallet(selectedAccount.provider, assetFrom.chain)
              if (!wallet) throw new Error(t('error.privateOrderFailed'))
              const assetValue = await AssetValue.from({ asset: assetFrom.identifier, value: quote.sellAmount, fromBaseDecimal: assetFrom.decimals })
              return (wallet as { transfer: (args: unknown) => Promise<string> }).transfer({
                assetValue,
                recipient: quote.inboundAddress,
                feeOptionKey: FeeOption.Fast,
                ...(quote.memo ? { memo: quote.memo } : {})
              })
            })()
          : uSwap.swap({
              route: route as never,
              feeOptionKey: FeeOption.Fast
            })
      ).then((hash: string) => {
        const uid = generateId()
        setTransaction({
          uid,
          provider: provider,
          chainId: getChainConfig(assetFrom.chain).chainId,
          hash: hash,
          timestamp: new Date(),
          estimatedTime: quote.estimatedTime?.total,
          assetFrom: assetFrom,
          assetTo: assetTo,
          // A private order restates the deposit with the venue's own rounding; the history shows what was sent.
          amountFrom: privately ? quote.sellAmount : valueFrom.toSignificant(),
          amountTo: new USwapNumber(quote.expectedBuyAmount).toSignificant(),
          addressFrom: quote.sourceAddress,
          addressTo: quote.destinationAddress || '',
          addressDeposit: quote.inboundAddress,
          status: 'pending',
          limitSwapMemo: isLimitSwap ? quote.memo : undefined,
          limitPrice:
            isLimitSwap && limitSwapBuyAmount && !valueFrom.eq(0)
              ? USwapNumber.fromBigInt(BigInt(limitSwapBuyAmount), 8).div(valueFrom).toSignificant()
              : undefined,
          providerSwapId: info?.tradeId,
          providerEngine: info?.engine,
          providerSwapSecret: info?.secret
        })

        setAmountFrom('')
        refetchBalance()
        // A parked replacement for a cancelled limit order has now been placed.
        setReplacementOrder(undefined)

        onOpenChange(false)
        return hash
      })
    })
      .catch((err: any) => {
        setSubmitting(false)
        throw err
      })

    toast.promise(broadcast, {
      loading: t('toast.submittingTransaction'),
      success: () => t('toast.transactionSubmitted'),
      error: (err: unknown) => readableError(err, t('toast.errorSubmitting'), assetFrom.chain)
    })
  }

  return (
    <Credenza open={isOpen} onOpenChange={onOpenChange}>
      <CredenzaContent className="flex h-auto max-h-5/6 flex-col md:max-w-2xl">
        {quote ? (
          <>
            <SwapConfirm quote={quote} priceImpact={priceImpact} />

            <div className="space-y-3 p-4 pt-2 md:p-8 md:pt-2">
              {addressProblem && (
                <SwapError error={new Error(t(addressProblem === 'refund' ? 'confirm.refundMismatch' : 'confirm.addressMismatch'))} />
              )}
              {requiresHighPriceImpactAcceptance && (
                <SwapAddressWarning
                  checked={highPriceImpactAccepted}
                  onCheckedChange={setHighPriceImpactAccepted}
                  text={isPrivateProvider(provider) ? t('warning.highPriceImpactPrivate') : t('warning.highPriceImpact')}
                />
              )}
              <GenericButton colorType="3" size="large" className="w-full" onClick={() => onConfirm()} disabled={!quote || submitting || confirmBlocked}>
                {submitting ? <LoaderCircle size={20} className="animate-spin" /> : <span>{isLimitSwap ? t('confirm.buttonLimit') : t('confirm.button')}</span>}
              </GenericButton>
            </div>
          </>
        ) : (
          <SwapRecipient provider={provider} onFetchQuote={quote => setQuote(quote)} />
        )}
      </CredenzaContent>
    </Credenza>
  )
}
