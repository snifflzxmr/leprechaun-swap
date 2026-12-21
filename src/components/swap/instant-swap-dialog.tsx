import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Chain, getChainConfig, USwapNumber } from '@tcswap/core'
import { ProviderName, USwapError } from '@tcswap/helpers'
import { QuoteResponseRoute, USwapApi } from '@tcswap/helpers/api'
import { LoaderCircle } from 'lucide-react'
import { Credenza, CredenzaContent } from '@/components/ui/credenza'
import { InstantSwap } from '@/components/swap/instant-swap'
import { SwapAddressWarning } from '@/components/swap/swap-address-warning'
import { SwapConfirm } from '@/components/swap/swap-confirm'
import { SwapError } from '@/components/swap/swap-error'
import { SwapRecipient } from '@/components/swap/swap-recipient'
import { GenericButton } from '@/components/generic-button'
import { useSwapRates } from '@/hooks/use-rates'
import { useAssetFrom, useAssetTo, useSwap } from '@/hooks/use-swap'
import { ensureAggregatorClient } from '@/lib/aggregator'
import { quoteAddressMismatch } from '@/lib/quote-address'
import { moneroPaymentUri, xmrDeposit } from '@/lib/xmr-deposit'
import { isXmrAssetId, isXmrChain } from '@/lib/xmr'
import { isZanoAssetId, isZanoChain, showZanoAmount, tokenIsZano } from '@/lib/zano'
import { zanoPaymentUri } from '@/lib/zano-deposit'
import { isPrivateProvider, privateMeta } from '@/lib/private-provider'
import { resolvePriceImpact, toXrpXAddress } from '@/lib/swap-helpers'
import { generateId } from '@/lib/utils'
import { useIsLimitSwap, useLimitSwapBuyAmount } from '@/store/limit-swap-store'
import { useSetTransaction } from '@/store/transaction-store'

interface InstantSwapDialogProps {
  provider: ProviderName
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

export interface DepositChannel {
  qrCodeData: string
  address: string
  value: string
  expiration?: number
  // A memo the deposit must carry (a provider's deposit tag); none for a plain transfer.
  memo?: string
  provider?: ProviderName
  // The history entry tracking this deposit, so the screen can follow its status.
  txUid?: string
  // Set for an XMR deposit: Monero confirmations THORChain asked for. There is no memo to show.
  confirmationBlocks?: number
}

export const InstantSwapDialog = ({ provider, isOpen, onOpenChange }: InstantSwapDialogProps) => {
  const t = useTranslations('swap')
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const { valueFrom } = useSwap()
  const setTransaction = useSetTransaction()
  const isLimitSwap = useIsLimitSwap()
  const limitSwapBuyAmount = useLimitSwapBuyAmount()
  const { rateFrom, rateTo } = useSwapRates()

  const [quote, setQuote] = useState<(QuoteResponseRoute & { qrCodeDataURL?: string }) | undefined>(undefined)
  const [channel, setChannel] = useState<DepositChannel | undefined>(undefined)
  const [creatingChannel, setCreatingChannel] = useState(false)
  const [error, setError] = useState<Error | undefined>()
  const [highPriceImpactAccepted, setHighPriceImpactAccepted] = useState(false)

  const priceImpact = resolvePriceImpact(quote, rateFrom, rateTo)
  const requiresHighPriceImpactAcceptance = !isLimitSwap && !!priceImpact && priceImpact.gt(2)
  const addressProblem = quote ? quoteAddressMismatch(quote) : null
  const confirmBlocked = (requiresHighPriceImpactAcceptance && !highPriceImpactAccepted) || !!addressProblem

  if (!assetFrom || !assetTo) return null

  const createChannel = (
    quote: QuoteResponseRoute,
    qrCodeData: string,
    address: string,
    value: string,
    expiration?: number,
    memo?: string,
    confirmationBlocks?: number
  ) => {
    const uid = generateId()
    setChannel({
      qrCodeData,
      address,
      value,
      expiration,
      memo,
      provider,
      txUid: uid,
      confirmationBlocks
    })

    const sentAmount = new USwapNumber(value)

    setTransaction({
      uid,
      provider,
      chainId: isXmrChain(assetFrom.chain) ? 'xmr' : isZanoChain(assetFrom.chain) ? 'zano' : getChainConfig(assetFrom.chain).chainId,
      timestamp: new Date(),
      estimatedTime: quote.estimatedTime?.total,
      assetFrom,
      assetTo,
      amountFrom: value,
      amountTo: tokenIsZano(assetTo) ? showZanoAmount(quote.expectedBuyAmount) : new USwapNumber(quote.expectedBuyAmount).toSignificant(),
      addressTo: quote.destinationAddress || '',
      addressDeposit: address,
      status: 'not_started',
      qrCodeData,
      depositMemo: memo,
      expiration,
      limitSwapMemo: isLimitSwap ? quote.memo : undefined,
      limitPrice:
        isLimitSwap && limitSwapBuyAmount && !sentAmount.eq(0)
          ? USwapNumber.fromBigInt(BigInt(limitSwapBuyAmount), 8).div(sentAmount).toSignificant()
          : undefined,
      providerSwapId: privateMeta(quote)?.tradeId,
      providerEngine: privateMeta(quote)?.engine,
      providerSwapSecret: privateMeta(quote)?.secret
    })
  }

  const onConfirm = () => {
    if (!quote || !assetFrom || quoteAddressMismatch(quote)) return

    // A deposit-address provider created the order on the non-dry quote: the deposit address,
    // exact amount and QR code are already on the route, so there is no channel to register.
    if (provider === 'NEAR' || isPrivateProvider(provider)) {
      if (!quote.inboundAddress) {
        setError(new Error(t('error.preflightRequest')))
        return
      }
      const memo = isPrivateProvider(provider) ? quote.memo : undefined
      const sellingXmr = isXmrChain(assetFrom.chain) || isXmrAssetId(assetFrom.identifier)
      const sellingZano = isZanoChain(assetFrom.chain) || isZanoAssetId(assetFrom.identifier)
      const encoded = memo && assetFrom.chain === Chain.Ripple ? toXrpXAddress(quote.inboundAddress, memo) : undefined
      // XMR has no wallet on this site. The QR is a monero: URI that carries the amount.
      // ZANO uses the documented zano: send link. A deposit payment id stays on the screen.
      const qrText = sellingXmr
        ? moneroPaymentUri(quote.inboundAddress, quote.sellAmount)
        : sellingZano
          ? zanoPaymentUri(quote.inboundAddress, quote.sellAmount)
          : encoded || quote.inboundAddress!
      const open = (qr: string) =>
        createChannel(quote, qr, quote.inboundAddress!, quote.sellAmount, quote.expiration ? Number(quote.expiration) : undefined, sellingXmr ? undefined : memo)
      const paint =
        !sellingXmr && !sellingZano && quote.qrCodeDataURL
          ? Promise.resolve(quote.qrCodeDataURL)
          : import('qrcode').then(({ toDataURL }) => toDataURL(qrText, { margin: 1, errorCorrectionLevel: 'M', width: 280 }))
      void paint.then(open).catch(() => setError(new Error(t('error.preflightRequest'))))
      return
    }

    if (!quote.memo) {
      setError(new Error(t('error.memoMissing')))
      return
    }

    setCreatingChannel(true)
    setError(undefined)

    ensureAggregatorClient()
    USwapApi.registerMemoless(
      {
        asset: assetFrom.identifier,
        memo: quote.memo,
        requested_in_asset_amount: valueFrom.toSignificant()
      },
      {
        retry: {
          maxRetries: 0
        }
      }
    )
      .then(data => {
        const suggestedInAssetAmount = data.suggested_in_asset_amount
        if (!suggestedInAssetAmount) {
          throw new Error(t('error.calculateSuggestedAmount'))
        }

        return USwapApi.preflightMemoless({
          asset: assetFrom.identifier,
          reference: data.reference,
          amount: suggestedInAssetAmount
        }).then(preflight => ({
          ...preflight,
          suggested_in_asset_amount: suggestedInAssetAmount
        }))
      })
      .then(async preflight => {
        if (!preflight.data.inbound_address) throw new Error(t('error.preflightRequest'))
        const sellingXmr = isXmrChain(assetFrom.chain) || isXmrAssetId(assetFrom.identifier)
        const blocks = (quote as { inboundConfirmationBlocks?: number }).inboundConfirmationBlocks
        let qr = preflight.data.qr_code_data_url
        // XMR cannot carry the swap memo. The registered reference is the amount, and the QR is a monero: URI.
        if (sellingXmr) {
          const deposit = xmrDeposit(preflight.data.inbound_address, preflight.suggested_in_asset_amount, blocks)
          if (!deposit) throw new Error(t('error.preflightRequest'))
          const { toDataURL } = await import('qrcode')
          qr = await toDataURL(deposit.uri, { margin: 1, errorCorrectionLevel: 'M', width: 280 })
        }
        if (!qr) throw new Error(t('error.preflightRequest'))

        createChannel(
          quote,
          qr,
          preflight.data.inbound_address,
          preflight.suggested_in_asset_amount,
          preflight.data.seconds_remaining ? new Date().getTime() / 1000 + preflight.data.seconds_remaining : undefined,
          undefined,
          sellingXmr ? blocks : undefined
        )
      })
      .catch(err => {
        if (err instanceof USwapError) {
          const error = err.cause as any
          setError(new Error(error?.errorData?.error?.message || err.message))
        } else {
          setError(err)
        }
      })
      .finally(() => {
        setCreatingChannel(false)
      })
  }

  return (
    <Credenza open={isOpen} onOpenChange={onOpenChange}>
      <CredenzaContent className="address-dialog flex h-auto max-h-5/6 flex-col md:max-w-xl">
        {channel ? (
          <InstantSwap assetFrom={assetFrom} assetTo={assetTo} channel={channel} onClose={() => onOpenChange(false)} />
        ) : quote ? (
          <>
            <SwapConfirm quote={quote} priceImpact={priceImpact} />

            {error && (
              <div className="px-8 pt-2 pb-4">
                <SwapError error={error} />
              </div>
            )}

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
              <GenericButton
                colorType={channel ? '1' : '3'}
                size="large"
                className="w-full"
                onClick={() => onConfirm()}
                disabled={creatingChannel || confirmBlocked}
              >
                {creatingChannel && <LoaderCircle size={20} className="animate-spin" />}
                <span>{creatingChannel ? t('confirm.confirming') : t('confirm.button')}</span>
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
