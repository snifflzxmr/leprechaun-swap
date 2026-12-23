import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { USwapNumber } from '@tcswap/core'
import { Skeleton } from '@/components/ui/skeleton'
import { AssetIcon } from '@/components/asset-icon'
import { chainLabel } from '@/components/connect-wallet/config'
import { DecimalInput } from '@/components/decimal/decimal-input'
import { DropdownCoinButton } from '@/components/dropdown-coin-button'
import { useDialog } from '@/components/global-dialog'
import { PriceImpact } from '@/components/swap/price-impact'
import { SwapQuoteTimer } from '@/components/swap/swap-quote-timer'
import { SwapSelectAsset } from '@/components/swap/swap-select-asset'
import { Tooltip } from '@/components/tooltip'
import { useQuote } from '@/hooks/use-quote'
import { useRoutedQuote } from '@/hooks/use-routed-quote'
import { useSwapRates } from '@/hooks/use-rates'
import { useAssetTo, useSetAssetTo } from '@/hooks/use-swap'
import { useIsLimitSwap, useIsPrivateSend, useLimitSwapBuyAmount } from '@/store/limit-swap-store'
import { startPrivateSendOnSamePick } from '@/store/swap-store'
import { cn, toCurrencyFixed } from '@/lib/utils'
import { showZanoAmount, tokenIsZano } from '@/lib/zano'

export const SwapInputTo = ({ priceImpact }: { priceImpact?: USwapNumber }) => {
  const t = useTranslations('swap')
  const assetTo = useAssetTo()
  const setAssetTo = useSetAssetTo()
  const { quote, isLoading, refetch } = useQuote()
  const { quote: routedQuote, isLoading: routedLoading } = useRoutedQuote()
  const { openDialog } = useDialog()
  const { rateTo } = useSwapRates()
  const isLimitSwap = useIsLimitSwap()
  const limitSwapBuyAmount = useLimitSwapBuyAmount()
  const isPrivateSend = useIsPrivateSend()
  const buyLabel = isPrivateSend ? t('input.recipientGets') : t('input.buy')

  const value =
    isLimitSwap && limitSwapBuyAmount
      ? USwapNumber.fromBigInt(BigInt(limitSwapBuyAmount), 8)
      : quote
        ? new USwapNumber(quote.expectedBuyAmount)
        : routedQuote
          ? new USwapNumber(routedQuote.expectedBuyAmount)
          : undefined

  const fiatValueTo = rateTo && value ? value.mul(rateTo) : undefined

  const [isSelectOpen, setIsSelectOpen] = useState(false)
  const [landed, setLanded] = useState(false)
  const wasLoading = useRef(false)
  const hasOpenDialogs = useDialog(state => state.dialogs.length > 0)

  useEffect(() => {
    if (isLoading || routedLoading) {
      wasLoading.current = true
      return
    }
    if (!wasLoading.current || !(quote || routedQuote)) return
    wasLoading.current = false
    setLanded(true)
    const id = window.setTimeout(() => setLanded(false), 820)
    return () => window.clearTimeout(id)
  }, [isLoading, quote, routedLoading, routedQuote])

  useEffect(() => {
    if (!hasOpenDialogs) setIsSelectOpen(false)
  }, [hasOpenDialogs])

  const onClick = () => {
    setIsSelectOpen(true)
    openDialog(SwapSelectAsset, {
      selected: assetTo,
      onSelectAsset: asset => {
        startPrivateSendOnSamePick(asset, 'to')
        setAssetTo(asset)
      }
    })
  }

  return (
    <div
      className={cn('swap-field bg-swap-bloc rounded-15 border p-4 sm:p-5', (isLoading || routedLoading) && 'is-quoting', landed && 'is-landed')}
      aria-busy={isLoading || routedLoading}
    >
      <div className="mb-3 flex items-center justify-between">
        <label htmlFor="swap-buy-amount" className="text-txt-label-small text-xs font-semibold tracking-wide uppercase">
          {buyLabel}
        </label>
        <SwapQuoteTimer quote={quote} isLoading={isLoading} refetch={refetch} />
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="relative min-h-[46px]">
            <DecimalInput
              id="swap-buy-amount"
              className={cn(
                'text-txt-high-contrast min-h-[46px] w-full bg-transparent text-2xl leading-none font-medium tabular-nums outline-none',
                (isLoading || routedLoading) && 'opacity-0'
              )}
              amount={
                tokenIsZano(assetTo ?? {}) && quote?.expectedBuyAmount && !(isLimitSwap && limitSwapBuyAmount)
                  ? showZanoAmount(quote.expectedBuyAmount)
                  : value
                    ? value.toSignificant()
                    : ''
              }
              onAmountChange={() => null}
              autoComplete="off"
              disabled
            />
            {(isLoading || routedLoading) && <div className="quote-shimmer absolute inset-y-1 left-0 w-36 max-w-full" aria-hidden="true" />}
          </div>
          <div className="flex gap-2 text-sm font-medium">
            <span className="text-txt-label-small">
              {fiatValueTo ? toCurrencyFixed(fiatValueTo.toCurrency('$', { trimTrailingZeros: false })) : '\u00a0'}
            </span>
            {priceImpact && (
              <Tooltip content={t('confirm.priceImpact')}>
                <span>
                  (<PriceImpact priceImpact={priceImpact} />)
                </span>
              </Tooltip>
            )}
          </div>
        </div>
        {!isPrivateSend && (
          <DropdownCoinButton aria-label={`${t('selectAsset.title')}: ${buyLabel}`} open={isSelectOpen} onClick={onClick}>
            <span className="flex items-center gap-2">
              <AssetIcon asset={assetTo} className="size-[30px] [&_img]:size-[30px]" />
              <span className="flex w-16 flex-col items-start gap-1 text-left">
                <span className="inline-block w-full truncate text-base leading-none font-medium">
                  {assetTo ? assetTo.ticker : <Skeleton className="h-4 w-12" />}
                </span>
                <span className="text-icon-btn-default inline-block w-full truncate text-xs leading-none font-medium">
                  {assetTo?.chain ? chainLabel(assetTo.chain) : <Skeleton className="h-3 w-16" />}
                </span>
              </span>
            </span>
          </DropdownCoinButton>
        )}
      </div>
    </div>
  )
}
