'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { AssetValue, USwapNumber } from '@tcswap/core'
import { type MemolessAsset } from '@tcswap/helpers/api'
import { chainLabel } from '@/components/connect-wallet/config'
import { CannabisLeaf } from '@/components/cannabis-leaf'
import { Asset } from '@/components/swap/asset'
import { SwapAddressFrom } from '@/components/swap/swap-address-from'
import { SwapButton } from '@/components/swap/swap-button'
import { SwapDetails } from '@/components/swap/swap-details'
import { SwapRoutes } from '@/components/swap/swap-routes'
import { ClearnetTip } from '@/components/clearnet-tip'
import { NoJsHint } from '@/components/swap/no-js-hint'
import { SwapError } from '@/components/swap/swap-error'
import { ChainStatusStrip } from '@/components/swap/chain-status-strip'
import { SwapCompare } from '@/components/swap/swap-compare'
import { SwapHaltBanner } from '@/components/swap/swap-halt-banner'
import { RoutedSwapPanel } from '@/components/swap/routed-swap-breakdown'
import { RoutedSwapResume } from '@/components/swap/routed-swap-resume'
import { SwapInputFrom } from '@/components/swap/swap-input-from'
import { SwapInputTo } from '@/components/swap/swap-input-to'
import { SwapLimit } from '@/components/swap/swap-limit'
import { SwapPrivateDisclaimer } from '@/components/swap/swap-private-disclaimer'
import { SwapPrivateMode } from '@/components/swap/swap-private-mode'
import { SwapSettings } from '@/components/swap/swap-settings'
import { SwapStreaming } from '@/components/swap/swap-streaming'
import { XmrBanner } from '@/components/xmr-banner'
import { SwapToggleAssets } from '@/components/swap/swap-toggle-assets'
import { isAssetInMode, useAssets } from '@/hooks/use-assets'
import { useMemolessAssets } from '@/hooks/use-memoless-assets'
import { useIsMemolessHalted } from '@/hooks/use-mimir'
import { useQuote } from '@/hooks/use-quote'
import { useRoutedQuote } from '@/hooks/use-routed-quote'
import { useSwapRates } from '@/hooks/use-rates'
import { useResolveSource } from '@/hooks/use-resolve-source'
import { useAssetFrom, useAssetTo, useSetAssetFrom, useSetAssetTo, useSwap } from '@/hooks/use-swap'
import { useTradingHalt } from '@/hooks/use-trading-halt'
import { useChainStatus } from '@/hooks/use-chain-status'
import { pickDefaultPair } from '@/lib/chain-status'
import { urlBuyAsset, urlNamesPair, useUrlParams } from '@/hooks/use-url-params'
import { useSelectedAccount } from '@/hooks/use-wallets'
import { resolvePriceImpact } from '@/lib/swap-helpers'
import { XMR_DEPOSITS_PAUSED } from '@/lib/xmr-deposit'
import { isXmrAssetId, isXmrChain } from '@/lib/xmr'
import { isZanoAssetId, isZanoChain } from '@/lib/zano'
import { cn } from '@/lib/utils'
import { useIsLimitSwap, useIsPrivateSend, useSetIsLimitSwap, useSetIsPrivateSwap } from '@/store/limit-swap-store'
import { useSwapStore } from '@/store/swap-store'

type SwapMode = 'swap' | 'limit' | 'private'

const DEFAULT_SELL = 'BTC.BTC'
const DEFAULT_BUY = 'ETH.ETH'

export const Swap = () => {
  const t = useTranslations('swap')
  const menu = useTranslations('menu')
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const setAssetFrom = useSetAssetFrom()
  const setAssetTo = useSetAssetTo()
  const selectedAccount = useSelectedAccount()
  const isLimitSwap = useIsLimitSwap()
  const setIsLimitSwap = useSetIsLimitSwap()
  const setIsPrivateSwap = useSetIsPrivateSwap()
  const isPrivateSend = useIsPrivateSend()
  const pairKey = useSwapStore(state => `${state.assetFrom?.identifier}|${state.assetTo?.identifier}`)
  const { assets } = useAssets()
  const { valueFrom } = useSwap()
  const { quote, error: quoteError, isLoading: quoteLoading, haltedNotices } = useQuote()
  const { quote: routedQuote, error: routedError, isLoading: routedLoading } = useRoutedQuote()
  const { assets: memolessAssets } = useMemolessAssets()
  const isMemolessHalted = useIsMemolessHalted()
  const { rateFrom, rateTo } = useSwapRates()
  const { isHalted, chains: haltedChains, details: haltDetails } = useTradingHalt()
  const { unusable, ready: chainsReady } = useChainStatus()
  const autoPair = useRef<string | null>(null)

  const isPrivateTab = useUrlParams()
  useResolveSource()

  useEffect(() => {
    AssetValue.loadStaticAssets()
  }, [])

  const mode: SwapMode = isPrivateTab ? 'private' : isLimitSwap ? 'limit' : 'swap'

  // Each setter clears the other mode, so one call describes the tab.
  const setMode = (next: SwapMode) => {
    if (next === 'private') return setIsPrivateSwap(true)
    if (next === 'limit') return setIsLimitSwap(true)
    setIsLimitSwap(false)
    setIsPrivateSwap(false)
  }

  // Each tab has its own asset list (the native protocols' or the private catalogue's). Switching tabs keeps a
  // selection both list and replaces one only the other does, so the form never quotes an asset
  // the current provider does not know. Leaving a private send restores the URL's buy asset.
  useEffect(() => {
    if (!assets?.length) return

    // Read the pair from the store, not the render closure: on a first visit useUrlParams sets
    // the pair from the URL in this same commit, and the closure still holds the empty pair.
    const { assetFrom, assetTo } = useSwapStore.getState()

    const inMode = (asset?: Asset) => !!asset && isAssetInMode(asset, isPrivateTab)

    // The home page has no pair in the URL. Skip a chain every network has paused, and leave a pair
    // the user picked (or a link named) alone so the halt message can say which network paused it.
    if (!isPrivateTab && chainsReady && !urlNamesPair()) {
      const key = `${assetFrom?.identifier ?? ''}>${assetTo?.identifier ?? ''}`
      const ours = autoPair.current === null || autoPair.current === key
      const blocked = !assetFrom || !assetTo || unusable.has(assetFrom.chain.toUpperCase()) || unusable.has(assetTo.chain.toUpperCase())
      if (ours && blocked) {
        const picked = pickDefaultPair(assets.filter(asset => inMode(asset)), unusable)
        if (picked.sell && picked.buy) {
          autoPair.current = `${picked.sell.identifier}>${picked.buy.identifier}`
          if (picked.sell !== assetFrom) setAssetFrom(picked.sell)
          if (picked.buy !== assetTo) setAssetTo(picked.buy)
          return
        }
      }
      if (ours) autoPair.current = key
    }
    // Defaults before "any asset", so a fallback clashing with `other` doesn't land on the list's first entry.
    const replacement = (fallback: string, other?: Asset) => {
      const usable = (a: Asset) => inMode(a) && a.identifier !== other?.identifier
      for (const id of [fallback, DEFAULT_BUY, DEFAULT_SELL]) {
        const match = assets.find(a => a.identifier === id && usable(a))
        if (match) return match
      }
      return assets.find(usable)
    }

    const nextFrom = inMode(assetFrom) ? assetFrom : replacement(DEFAULT_SELL, isPrivateSend ? undefined : assetTo)
    const keepTo = inMode(assetTo) && assetTo?.identifier !== nextFrom?.identifier
    const nextTo = isPrivateSend ? nextFrom : keepTo ? assetTo : replacement(urlBuyAsset(assets)?.identifier ?? DEFAULT_BUY, nextFrom)

    if (nextFrom && nextFrom !== assetFrom) setAssetFrom(nextFrom)
    if (nextTo && nextTo !== assetTo) setAssetTo(nextTo)
    // Also reruns on pair changes: a saved same-asset pair rehydrates after the first run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPrivateTab, isPrivateSend, assets, pairKey, chainsReady, unusable])

  const xmrSell = !!assetFrom && (isXmrChain(assetFrom.chain) || isXmrAssetId(assetFrom.identifier))

  const memolessAsset: MemolessAsset | undefined = useMemo(() => {
    if (!memolessAssets || !assetFrom || !quote || !(quote.providers[0] === 'THORCHAIN' || quote.providers[0] === 'THORCHAIN_STREAMING')) return

    return memolessAssets.find(a => a.asset === assetFrom.identifier)
  }, [assetFrom, memolessAssets, quote])

  const memolessError: Error | undefined = useMemo(() => {
    if (!isPrivateTab && xmrSell && assetFrom) {
      // The reference that ties a THORChain XMR payment to its swap is registered the same way as any
      // other memoless deposit. A private XMR deposit is the exchange address, so that halt does not apply.
      if (isMemolessHalted) return new Error(XMR_DEPOSITS_PAUSED)
      const minAmount = new USwapNumber(10 ** -(8 - 5))
      if (valueFrom.lt(minAmount)) return new Error(t('error.minAmountNoWallet', { amount: minAmount.toSignificant(), ticker: assetFrom.ticker }))
      return
    }
    if (selectedAccount || !memolessAsset || !assetFrom) return
    // Without a wallet the deposit channel is the only route, so a HALTMEMOLESS spells out why the
    // button now asks for a wallet instead of quoting an instant swap.
    if (isMemolessHalted) return new Error(t('error.memolessHalted', { chain: chainLabel(assetFrom.chain) }))
    const minAmount = new USwapNumber(10 ** -(memolessAsset.decimals - 5))
    if (valueFrom.lt(minAmount)) return new Error(t('error.minAmountNoWallet', { amount: minAmount.toSignificant(), ticker: assetFrom.ticker }))
  }, [memolessAsset, selectedAccount, valueFrom, isMemolessHalted, t, xmrSell, assetFrom, isPrivateTab])

  // A private swap is paid into a deposit address the exchange hands out, so it needs no wallet on
  // any chain. Selling XMR is never signed here: the deposit screen shows the address and a monero: QR.
  // A native swap without a wallet needs a memoless channel for the sell asset.
  const instantSwapSupported = isPrivateTab || xmrSell || (!!memolessAsset && !isMemolessHalted)

  const priceImpact = useMemo(() => {
    return resolvePriceImpact(quote, rateFrom, rateTo)
  }, [quote, rateFrom, rateTo])

  return (
    <div className="swap-shell flex flex-col items-center justify-center px-4 pt-4 pb-6">
      <div className="w-full max-w-[540px]">
        <p className="swap-tagline text-txt-label-small mb-2 flex h-5 items-center justify-center gap-1.5 text-xs">
          <CannabisLeaf className="text-green-contrast size-3.5" />
          <span className="truncate">{t('luckyTagline')}</span>
        </p>
        <div className="mb-3 flex items-center justify-between">
          <div className="swap-modes flex cursor-pointer items-center text-sm font-semibold">
            <span
              data-active={mode === 'swap'}
              className={cn('swap-mode-tab', mode === 'swap' ? 'text-txt-contrast-1-default' : 'text-txt-text-modal')}
              onClick={() => setMode('swap')}
            >
              {t('tab.swap')}
            </span>
            <span
              data-active={mode === 'limit'}
              className={cn('swap-mode-tab', mode === 'limit' ? 'text-txt-contrast-1-default' : 'text-txt-text-modal')}
              onClick={() => setMode('limit')}
            >
              {t('tab.limit')}
            </span>
            <span
              data-active={mode === 'private'}
              className={cn('swap-mode-tab', mode === 'private' ? 'text-txt-contrast-1-default' : 'text-txt-text-modal')}
              onClick={() => setMode('private')}
            >
              {t('tab.private')}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <SwapAddressFrom />
            <SwapSettings />
          </div>
        </div>

        {!isPrivateTab && <ChainStatusStrip />}
        <XmrBanner />
        <div className="swap-card bg-modal rounded-20 relative space-y-1.25 border p-2 sm:p-2.5">
          {isPrivateTab && <SwapPrivateMode />}
          <SwapInputFrom />
          {!isPrivateSend && <SwapToggleAssets />}
          <SwapInputTo priceImpact={priceImpact} />
          {mode === 'swap' && <SwapStreaming />}
          {isLimitSwap && <SwapLimit quote={quote} />}
          {isPrivateTab && (isXmrChain(assetFrom?.chain) || isXmrAssetId(assetFrom?.identifier) || isXmrChain(assetTo?.chain) || isXmrAssetId(assetTo?.identifier)) && (
            <p className="text-txt-label-small px-2 text-xs leading-relaxed">{t('private.xmrNote')}</p>
          )}
          {isPrivateTab && (isZanoChain(assetFrom?.chain) || isZanoAssetId(assetFrom?.identifier) || isZanoChain(assetTo?.chain) || isZanoAssetId(assetTo?.identifier)) && (
            <p className="text-txt-label-small px-2 text-xs leading-relaxed">
              {t('private.zanoNote')}{' '}
              <a className="underline underline-offset-2" href="/signals/zano">
                {menu('signals')}
              </a>
            </p>
          )}
          {isPrivateTab && <SwapPrivateDisclaimer />}
          <SwapButton instantSwapSupported={instantSwapSupported} instantSwapAvailable={!memolessError} />
        </div>
        <NoJsHint />

        {isHalted && !isPrivateTab && !routedQuote && !routedLoading && !routedError && (
          <div className="pt-2">
            <SwapHaltBanner chains={haltedChains} details={haltDetails} />
          </div>
        )}
        {!isPrivateTab && !isHalted && haltedNotices.length > 0 && !routedQuote && (
          <p className="text-txt-label-small px-4 pt-2 text-xs leading-relaxed">{haltedNotices.join(' ')}</p>
        )}

        {!isPrivateTab && !routedQuote && <SwapCompare />}
        {!routedQuote && <SwapRoutes />}
        {!isPrivateTab && <RoutedSwapResume />}
        {!isPrivateTab && <RoutedSwapPanel />}
        <ClearnetTip />
        {!routedQuote && <SwapDetails />}

        {memolessError && (
          <div className="px-4 pt-2">
            <SwapError error={memolessError} />
          </div>
        )}
        {isPrivateTab && !quoteLoading && quoteError && (
          <div className="px-4 pt-2">
            <SwapError error={quoteError instanceof Error ? quoteError : new Error('No no-KYC, no-log route is available for this pair.')} />
          </div>
        )}
        {!isPrivateTab && !quoteLoading && !routedLoading && !routedQuote && (routedError || (!isHalted && quoteError)) && (
          <div className="px-4 pt-2">
            <SwapError error={new Error(routedError || (quoteError instanceof Error ? quoteError.message : t('error.quoteFailed')))} />
          </div>
        )}
      </div>
    </div>
  )
}
