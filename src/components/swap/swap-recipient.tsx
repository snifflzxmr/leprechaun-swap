import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Chain } from '@tcswap/core'
import { WalletIcon } from '@/components/wallet-icon'
import { ProviderName, USwapError } from '@tcswap/helpers'
import { QuoteResponseRoute } from '@tcswap/helpers/api'
import { LoaderCircle } from 'lucide-react'
import { CredenzaHeader, CredenzaTitle } from '@/components/ui/credenza'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { AddressSafety } from '@/components/address-safety'
import { chainLabel } from '@/components/connect-wallet/config'
import { Icon } from '@/components/icons'
import { Asset } from '@/components/swap/asset'
import { SwapAddressWarning } from '@/components/swap/swap-address-warning'
import { SwapError } from '@/components/swap/swap-error'
import { GenericButton } from '@/components/generic-button'
import { Tooltip } from '@/components/tooltip'
import { useIsMobile } from '@/hooks/use-mobile'
import { useAddressCode } from '@/hooks/use-address-code'
import { useResolvedName } from '@/hooks/use-resolved-name'
import { AddressCheck, useValidAddress } from '@/hooks/use-valid-address'
import { useAssetFrom, useAssetTo, useCustomInterval, useCustomQuantity, useSlippage, useSwap } from '@/hooks/use-swap'
import { useAccounts, useSelectedAccount } from '@/hooks/use-wallets'
import { getQuotes } from '@/lib/api'
import { useQuote } from '@/hooks/use-quote'
import { resolveQuoteError } from '@/lib/errors'
import { prepareQuoteForLimitSwap } from '@/lib/memo-helpers'
import { isPrivateProvider, privateMeta } from '@/lib/private-provider'
import {
  isDepositOnlyPrivateSell,
  isMayaProvider,
  isTaprootAddress,
  isValidDestinationMemo,
  supportsPrivateMemo
} from '@/lib/swap-helpers'
import { cn, truncate } from '@/lib/utils'
import { XMR_REFUND_HINT } from '@/lib/xmr-deposit'
import { isXmrChain, isXmrAssetId } from '@/lib/xmr'
import { isZanoAssetId, isZanoChain, sellAmountForAsset } from '@/lib/zano'
import { useIsLimitSwapPaused, useLimitSwapMaxBlocks } from '@/hooks/use-mimir'
import { useIsLimitSwap, useLimitSwapBuyAmount, useLimitSwapExpiry } from '@/store/limit-swap-store'
import { useReplacementOrder } from '@/store/replacement-order-store'
import { WalletAccount } from '@/store/wallets-store'

interface SwapRecipientProps {
  provider: ProviderName
  onFetchQuote: (
    quote: QuoteResponseRoute & { destinationMemo?: string; submittedDestination?: string; submittedRefund?: string }
  ) => void
}

export const SwapRecipient = ({ provider, onFetchQuote }: SwapRecipientProps) => {
  const t = useTranslations('swap')
  const isMobile = useIsMobile()
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const slippage = useSlippage()
  const customInterval = useCustomInterval()
  const customQuantity = useCustomQuantity()
  const accounts = useAccounts()
  const selectedAccount = useSelectedAccount()
  const isLimitSwap = useIsLimitSwap()
  const limitSwapBuyAmount = useLimitSwapBuyAmount()
  const limitSwapExpiry = useLimitSwapExpiry()
  const limitSwapMaxAge = useLimitSwapMaxBlocks()
  const isLimitSwapPaused = useIsLimitSwapPaused()

  const { valueFrom, amountFrom } = useSwap()
  const chosen = privateMeta(useQuote().pricingQuote)
  const [quoting, setQuoting] = useState(false)
  const autoFetched = useRef(false)
  const [quoteError, setQuoteError] = useState<Error | undefined>()

  // A replacement for a cancelled limit order keeps the destination the original order paid out to.
  const replacementOrder = useReplacementOrder()
  const [destinationAddress, setDestinationAddress] = useState<string>(() => replacementOrder?.destination ?? '')
  const [refundAddress, setRefundAddress] = useState<string>('')
  const [pastedField, setPastedField] = useState<{ refund: boolean; destination: boolean }>({ refund: false, destination: false })
  const [destinationMemo, setDestinationMemo] = useState('')
  const [refundAsked, setRefundAsked] = useState(false)
  const [warningChecked, setWarningChecked] = useState(false)
  const [warningCheckedLTC, setWarningCheckedLTC] = useState(false)
  // Read-only on mobile until touched: focus gets moved into the field (e.g. by ticking the warning) and raises the keyboard.
  const [editingField, setEditingField] = useState<'refund' | 'destination'>()

  if (!assetFrom || !assetTo) return null

  // A private payout comes from the instant exchange, not THORChain's Router, so an EIP-7702 delegated
  // address can receive it and the self-custody and LTC MWEB acknowledgements do not apply.
  const isPrivate = isPrivateProvider(provider)
  const sellingXmr = isXmrChain(assetFrom.chain) || isXmrAssetId(assetFrom.identifier)
  const sellingZano = isZanoChain(assetFrom.chain) || isZanoAssetId(assetFrom.identifier)
  // Without a wallet the user names the refund address. A private order asks for one only when the
  // exchange says it needs one. XMR hides the sender, and ZANO is not signed here, so the refund is mandatory.
  const depositOrder = sellingXmr || sellingZano || (!selectedAccount && (provider === 'NEAR' || isPrivate)) || (isPrivate && isDepositOnlyPrivateSell(true, assetFrom.chain))
  const refundRequired = sellingXmr || sellingZano || (depositOrder && (!isPrivate || refundAsked))
  const options = accounts.filter(a => a.network === assetTo.chain)
  const isMayachain = isMayaProvider(provider)
  const isTaprootDestination = isMayachain && assetTo.chain === Chain.Bitcoin && isTaprootAddress(destinationAddress)
  // Optional: a self-custody wallet needs none, an exchange deposit address needs its memo / tag.
  const hasMemo = isPrivate && supportsPrivateMemo(assetTo)
  const memo = hasMemo ? destinationMemo.trim() : ''
  const isMemoInvalid = hasMemo && !isValidDestinationMemo(assetTo.chain, memo)

  const destinationCheck = useValidAddress(destinationAddress, assetTo.chain)
  const refundCheck = useValidAddress(refundAddress, assetFrom.chain)

  // A THORName / MAYAName typed instead of an address is replaced by the
  // address it registered for the chain. Only input that has been validated and
  // rejected as an address is looked up, so a pasted address is never swapped
  // out for someone's alias, and a field waiting on either answer never reads
  // as invalid in between.
  const destinationName = useResolvedName(destinationCheck.isInvalid ? destinationAddress : '', assetTo.chain)
  const refundName = useResolvedName(refundCheck.isInvalid ? refundAddress : '', assetFrom.chain)

  // THORChain pays a native outbound through the Router's `to.send()`, so an address that runs code
  // on receipt - a contract, or an EOA that delegated itself away under EIP-7702 - cannot be paid.
  // A private payout rejects a token contract as the destination. The exchange pays from its own wallet.
  const destinationCode = useAddressCode(destinationAddress, assetTo.chain, destinationCheck.isValid && !destinationName.isResolving)
  const isDelegatedDestination = !isPrivate && destinationCode.isDelegated
  const isUnsupportedDestination = isDelegatedDestination || destinationCode.isContract

  useEffect(() => {
    if (destinationName.address) setDestinationAddress(destinationName.address)
  }, [destinationName.address])

  useEffect(() => {
    if (refundName.address) setRefundAddress(refundName.address)
  }, [refundName.address])

  const fetchQuote = () => {
    setQuoting(true)

    const isThorchain = provider === 'THORCHAIN' || provider === 'THORCHAIN_STREAMING'
    const supportsStreaming = isThorchain || isMayachain

    getQuotes({
      buyAsset: assetTo.identifier,
      sellAsset: assetFrom.identifier,
      sellAmount: sellAmountForAsset(assetFrom, amountFrom, valueFrom.toSignificant()),
      sourceAddress: selectedAccount?.address,
      destinationAddress: destinationAddress,
      refundAddress: refundRequired ? refundAddress : provider === 'MAYACHAIN' ? undefined : selectedAccount?.address,
      dry: !(depositOrder || selectedAccount),
      slippage: isLimitSwap ? 0 : (slippage ?? 99),
      providers: [provider],
      ...(isPrivate && chosen && { engine: chosen.engine, routeProvider: chosen.provider }),
      ...(memo && { destinationMemo: memo }),
      ...(supportsStreaming && !isLimitSwap && { streamingInterval: customInterval, streamingQuantity: customQuantity })
    })
      .then(quotes => {
        let quote = quotes[0]

        // For THORChain limit orders, modify the memo to use limit order format
        if (isLimitSwap && isThorchain) {
          quote = prepareQuoteForLimitSwap(quote, limitSwapBuyAmount, Math.min(limitSwapExpiry, limitSwapMaxAge))
        }

        // Carried on the quote so the confirm screen can show the memo; the route itself does not echo it.
        // submittedDestination / submittedRefund are what this request asked for. The confirm
        // step refuses the quote when the route pays somewhere else.
        const submittedRefund = refundRequired ? refundAddress : provider === 'MAYACHAIN' ? undefined : selectedAccount?.address
        onFetchQuote({
          ...(memo ? { ...quote, destinationMemo: memo } : quote),
          submittedDestination: destinationAddress.trim(),
          ...(submittedRefund?.trim() ? { submittedRefund: submittedRefund.trim() } : {})
        })
      })
      .catch(error => {
        const resolved = error instanceof USwapError ? resolveQuoteError(error) : error
        if (isPrivate && depositOrder && resolved?.message?.includes('refund address')) setRefundAsked(true)
        setQuoteError(resolved)
      })
      .finally(() => setQuoting(false))
  }

  const isLTC = !isPrivate && (assetFrom.ticker === 'LTC' || assetTo.ticker === 'LTC')
  const buttonEnabled =
    destinationCheck.isValid &&
    destinationAddress.length &&
    !isTaprootDestination &&
    !isUnsupportedDestination &&
    !isMemoInvalid &&
    !destinationCode.isChecking &&
    !quoting &&
    !(isLimitSwap && isLimitSwapPaused) &&
    (refundRequired ? refundCheck.isValid && refundAddress.length : true)

  // A replacement for a cancelled limit order already knows its destination, so it skips this step:
  // the quote is fetched on mount and the dialog opens straight on the confirm screen.
  useEffect(() => {
    if (!replacementOrder?.consumed || autoFetched.current || !buttonEnabled) return
    autoFetched.current = true
    fetchQuote()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replacementOrder?.consumed, buttonEnabled])

  const addressInput = (
    field: 'refund' | 'destination',
    asset: Asset,
    address: string,
    setAddress: (address: string) => void,
    check: AddressCheck,
    resolving: boolean,
    options: WalletAccount[] = []
  ) => {
    const currentOption = options.find(a => a.address.toLowerCase() === address.toLowerCase())
    // Nothing is wrong with a field that is still being checked or resolved.
    const isInvalid = check.isInvalid && !resolving
    const busy = check.isChecking || resolving

    return (
      <>
        <div className="relative">
          <Textarea
            placeholder={t('recipient.addressPlaceholder', { chain: chainLabel(asset.chain) })}
            value={address}
            aria-invalid={isInvalid}
            onChange={e => {
              const next = e.target.value
              setAddress(next)
              if (!next.trim()) setPastedField(current => ({ ...current, [field]: false }))
            }}
            onPaste={() => setPastedField(current => ({ ...current, [field]: true }))}
            enterKeyHint="done"
            readOnly={isMobile && editingField !== field}
            onPointerDown={() => setEditingField(field)}
            onBlur={() => setEditingField(undefined)}
            className={cn(
              'bg-input-modal-bg-active border-border-sub-container-modal-low',
              address.length ? 'pe-20' : options.length ? 'pe-28' : 'md:pe-24',
              { 'pl-12': currentOption }
            )}
            tabIndex={isMobile ? -1 : 0}
          />

          {currentOption && (
            <WalletIcon
              walletKey={currentOption.provider.toLowerCase()}
              alt={currentOption.provider}
              width={24}
              height={24}
              className="absolute top-1/2 left-4 -translate-y-1/2"
            />
          )}

          {address.length ? (
            <>
              {/* Beside the clear button, not in place of it: waiting on a name lasts long enough that losing the button would be felt. */}
              {busy && <LoaderCircle size={20} className="text-txt-label-small absolute end-14 top-1/2 -translate-y-1/2 animate-spin" />}

              <GenericButton
                size="small"
                icon={<Icon name="trash" />}
                className="absolute end-4 top-1/2 -translate-y-1/2"
                onClick={() => {
                  setAddress('')
                }}
              />
            </>
          ) : (
            <div className="absolute end-4 top-1/2 flex -translate-y-1/2 gap-2">
              {[...options].map((account, index) => (
                <Tooltip key={index} content={truncate(account.address)}>
                  <GenericButton
                    size="small"
                    className="rounded-xl"
                    icon={<WalletIcon walletKey={account.provider.toLowerCase()} alt={account.provider} width={24} height={24} />}
                    onClick={() => setDestinationAddress(account.address)}
                  />
                </Tooltip>
              ))}

              <GenericButton
                size="small"
                className="hidden md:block"
                onClick={() => {
                  navigator.clipboard.readText().then(text => {
                    setPastedField(current => ({ ...current, [field]: true }))
                    setAddress(text.trim())
                  })
                }}
              >
                {t('recipient.paste')}
              </GenericButton>
            </div>
          )}
        </div>

        <AddressSafety address={address} chain={asset.chain} pasted={pastedField[field]} invalid={isInvalid} />
      </>
    )
  }

  const nextButton = (
    <GenericButton
      colorType="3"
      size="large"
      className="w-full"
      onClick={fetchQuote}
      disabled={!buttonEnabled || (!isPrivate && !warningChecked) || (isLTC && !warningCheckedLTC)}
    >
      {quoting && <LoaderCircle size={20} className="animate-spin" />}
      <span>{quoting ? t('recipient.preparingSwap') : t('recipient.next')}</span>
    </GenericButton>
  )

  return (
    <>
      <CredenzaHeader>
        <CredenzaTitle>{refundRequired ? t('recipient.titleAddresses') : t('recipient.titleReceiving')}</CredenzaTitle>
      </CredenzaHeader>

      <ScrollArea className="relative flex min-h-0 flex-1 px-4 md:px-8" classNameViewport="flex-1 h-auto">
        <div className="mb-2 flex flex-col gap-6">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-6">
              {refundRequired && (
                <div className="flex flex-col gap-3">
                  <div className="text-txt-label-small text-sm font-semibold">{t('recipient.enterRefundAddress')}</div>
                  {sellingXmr && <p className="text-txt-label-small text-xs leading-relaxed">{XMR_REFUND_HINT}</p>}
                  {addressInput('refund', assetFrom, refundAddress, setRefundAddress, refundCheck, refundName.isResolving)}
                </div>
              )}

              <div className="flex flex-col gap-3">
                {refundRequired && <div className="text-txt-label-small text-sm font-semibold">{t('recipient.enterReceivingAddress')}</div>}
                {addressInput(
                  'destination',
                  assetTo,
                  destinationAddress,
                  setDestinationAddress,
                  destinationCheck,
                  destinationName.isResolving || destinationCode.isChecking,
                  options
                )}
                {isTaprootDestination && <div className="text-lucian text-xs font-semibold">{t('recipient.taprootNotSupported')}</div>}
                {isDelegatedDestination && <div className="text-lucian text-xs font-semibold">{t('recipient.delegatedNotSupported')}</div>}
                {destinationCode.isContract && <div className="text-lucian text-xs font-semibold">{t('recipient.contractNotSupported')}</div>}
              </div>

              {/* One field for a destination tag, memo, or comment, whatever the chain calls it. */}
              {hasMemo && (
                <div className="flex flex-col gap-3">
                  <Input
                    value={destinationMemo}
                    onChange={e => setDestinationMemo(e.target.value)}
                    placeholder={t('recipient.memoPlaceholder')}
                    aria-invalid={isMemoInvalid}
                    className="bg-input-modal-bg-active border-border-sub-container-modal-low"
                  />
                  {isMemoInvalid && (
                    <div className="text-lucian text-xs font-semibold">
                      {assetTo.chain === Chain.Ripple ? t('recipient.destinationTagInvalid') : t('recipient.memoInvalid')}
                    </div>
                  )}
                </div>
              )}
            </div>

            {!isPrivate && (
              <SwapAddressWarning
                checked={warningChecked}
                onCheckedChange={setWarningChecked}
                text={t('warning.selfCustody')}
                textAccent={t('warning.lossOfFunds')}
              />
            )}

            {isLTC && (
              <SwapAddressWarning
                checked={warningCheckedLTC}
                onCheckedChange={setWarningCheckedLTC}
                text={t('warning.ltcMweb')}
                textAccent={t('warning.lossOfFunds')}
              />
            )}
          </div>

          {quoteError && <SwapError error={quoteError} />}
        </div>

        {isMobile && <div className="pt-2 pb-4">{nextButton}</div>}

        <div className="from-modal pointer-events-none absolute inset-x-0 -bottom-px h-4 bg-linear-to-t to-transparent" />
      </ScrollArea>

      {!isMobile && <div className="p-8 pt-2">{nextButton}</div>}
    </>
  )
}
