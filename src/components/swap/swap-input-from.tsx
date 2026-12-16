import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Skeleton } from '@/components/ui/skeleton'
import { AssetIcon } from '@/components/asset-icon'
import { chainLabel } from '@/components/connect-wallet/config'
import { DecimalInput } from '@/components/decimal/decimal-input'
import { DropdownCoinButton } from '@/components/dropdown-coin-button'
import { useDialog } from '@/components/global-dialog'
import { SwapBalance } from '@/components/swap/swap-balance'
import { SwapSelectAsset } from '@/components/swap/swap-select-asset'
import { GenericButton } from '@/components/generic-button'
import { useBalance } from '@/hooks/use-balance'
import { useSwapRates } from '@/hooks/use-rates'
import { useAssetFrom, useSetAssetFrom, useSwap } from '@/hooks/use-swap'
import { useIsPrivateSend } from '@/store/limit-swap-store'
import { startPrivateSendOnSamePick } from '@/store/swap-store'
import { toCurrencyFixed } from '@/lib/utils'
import { tokenIsZano, ZANO_DECIMALS } from '@/lib/zano'

export const SwapInputFrom = () => {
  const t = useTranslations('swap')
  const isPrivateSend = useIsPrivateSend()
  const sellLabel = isPrivateSend ? t('input.send') : t('input.sell')
  const assetFrom = useAssetFrom()
  const setAssetFrom = useSetAssetFrom()
  const { openDialog } = useDialog()
  const { amountFrom, setAmountFrom, valueFrom, setValueFrom } = useSwap()
  const { balance } = useBalance()
  const { rateFrom: rate } = useSwapRates()

  const handleSetPercent = (percent: number) => {
    if (!balance) return
    setValueFrom(balance.spendable.mul(percent / 100))
  }

  const fiatValueFrom = rate ? valueFrom.mul(rate) : undefined

  const [isSelectOpen, setIsSelectOpen] = useState(false)
  const hasOpenDialogs = useDialog(state => state.dialogs.length > 0)

  useEffect(() => {
    if (!hasOpenDialogs) setIsSelectOpen(false)
  }, [hasOpenDialogs])

  const onClick = () => {
    setIsSelectOpen(true)
    openDialog(SwapSelectAsset, {
      selected: assetFrom,
      onSelectAsset: asset => {
        startPrivateSendOnSamePick(asset, 'from')
        setAssetFrom(asset)
      }
    })
  }

  return (
    <div className="swap-field bg-swap-bloc rounded-15 border p-4 sm:p-5">
      <label htmlFor="swap-sell-amount" className="text-txt-label-small mb-2 block text-xs font-semibold tracking-wide uppercase">
        {sellLabel}
      </label>

      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <DecimalInput
            id="swap-sell-amount"
            className="text-txt-high-contrast min-h-[46px] w-full bg-transparent text-2xl leading-none font-medium tabular-nums outline-none"
            amount={amountFrom}
            decimalScale={tokenIsZano(assetFrom ?? {}) ? ZANO_DECIMALS : undefined}
            onAmountChange={e => setAmountFrom(e)}
            autoComplete="off"
          />
          <div className="text-txt-label-small text-sm font-medium">
            {fiatValueFrom ? toCurrencyFixed(fiatValueFrom.toCurrency('$', { trimTrailingZeros: false })) : '\u00a0'}
          </div>
        </div>
        <DropdownCoinButton aria-label={`${t('selectAsset.title')}: ${sellLabel}`} open={isSelectOpen} onClick={onClick}>
          <span className="flex items-center gap-2">
            <AssetIcon asset={assetFrom} className="size-[30px] [&_img]:size-[30px]" />
            <span className="flex w-16 flex-col items-start gap-1 text-left">
              <span className="inline-block w-full truncate text-base leading-none font-medium">
                {assetFrom ? assetFrom.ticker : <Skeleton className="h-4 w-12" />}
              </span>
              <span className="text-icon-btn-default inline-block w-full truncate text-xs leading-none font-medium">
                {assetFrom?.chain ? chainLabel(assetFrom.chain) : <Skeleton className="h-3 w-16" />}
              </span>
            </span>
          </span>
        </DropdownCoinButton>
      </div>

      <div className="mt-2 flex items-end justify-between">
        <div className="flex gap-2">
          <GenericButton size="small" className="btn-ghost" onClick={() => setAmountFrom('')} disabled={amountFrom === ''}>
            {t('input.clear')}
          </GenericButton>
          <GenericButton size="small" className="btn-ghost" onClick={() => handleSetPercent(50)} disabled={!balance || balance.spendable.eqValue(0)}>
            50%
          </GenericButton>
          <GenericButton size="small" className="btn-ghost" onClick={() => handleSetPercent(100)} disabled={!balance || balance.spendable.eqValue(0)}>
            100%
          </GenericButton>
        </div>

        <SwapBalance />
      </div>
    </div>
  )
}
