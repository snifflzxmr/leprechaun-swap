import { useEffect, useMemo } from 'react'
import { RefetchOptions, useQuery } from '@tanstack/react-query'
import { USwapError } from '@tcswap/helpers'
import { QuoteResponseRoute } from '@tcswap/helpers/api'
import { AppConfig } from '@/config'
import { useAssetFrom, useAssetTo, useCustomInterval, useCustomQuantity, useSlippage, useSwap } from '@/hooks/use-swap'
import { getQuoteBundle } from '@/lib/api'
import { resolveQuoteError } from '@/lib/errors'
import { rankRoutes, type RankedRoutes } from '@/lib/privacy-score'
import { isPrivateProvider } from '@/lib/private-provider'
import { sellAmountForAsset } from '@/lib/zano'
import { useIsLimitSwap } from '@/store/limit-swap-store'
import { useIsPrivateSend, useIsPrivateSwap } from '@/store/private-swap-store'
import { useStealthStore } from '@/store/stealth-store'
import { useSwapStore } from '@/store/swap-store'

type UseQuote = {
  isLoading: boolean
  refetch: (options?: RefetchOptions) => void
  quote?: QuoteResponseRoute
  // The quote to price the pair by: `quote`, or while it refetches, the previous one for the same pair.
  pricingQuote?: QuoteResponseRoute
  ranked?: RankedRoutes<QuoteResponseRoute>
  stealth: boolean
  setStealth: (on: boolean) => void
  error: Error | null
  haltedNotices: string[]
}

export const useQuote = (): UseQuote => {
  const { valueFrom, amountFrom } = useSwap()
  const slippage = useSlippage()
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const customInterval = useCustomInterval()
  const customQuantity = useCustomQuantity()
  const streamingOn = useSwapStore(state => state.streaming !== false)
  const isPrivateSwap = useIsPrivateSwap()
  const isLimitSwap = useIsLimitSwap()
  const isPrivateSend = useIsPrivateSend()
  // Off forces one trade (interval 1, quantity 1). On keeps the saved sub-swap settings, which default to the protocol's split.
  const streamToggle = !isPrivateSwap && !isLimitSwap
  const interval = streamToggle && !streamingOn ? 1 : customInterval
  const quantity = streamToggle && !streamingOn ? 1 : customQuantity
  const stealthOn = useStealthStore(state => state.on)
  const stealthReady = useStealthStore(state => state.ready)
  const hydrateStealth = useStealthStore(state => state.hydrate)
  const setStealth = useStealthStore(state => state.setOn)

  useEffect(() => {
    hydrateStealth()
  }, [hydrateStealth])
  // Right after a tab/mode switch the pair lags a render behind (Swap fixes it in an effect); don't quote it.
  const pairMatchesMode = isPrivateSend === (!!assetFrom && assetFrom.identifier === assetTo?.identifier)

  const sellAmount = sellAmountForAsset(assetFrom, amountFrom, valueFrom.toSignificant())

  const queryKey = [
    'quote',
    sellAmount,
    assetFrom?.identifier,
    assetTo?.identifier,
    assetFrom?.chain,
    assetTo?.chain,
    slippage,
    interval,
    quantity,
    isPrivateSwap
  ]

  const {
    data: quoteBundle,
    refetch,
    isLoading,
    isRefetching,
    isPlaceholderData,
    error
  } = useQuery({
    queryKey: queryKey,
    queryFn: ({ signal }) => {
      if (valueFrom.eqValue(0)) return
      if (!assetFrom?.identifier || !assetTo?.identifier) return

      // The PRIVATE tab quotes the private provider alone; streaming is a native-protocol option.
      return getQuoteBundle(
        {
          buyAsset: assetTo.identifier,
          sellAsset: assetFrom.identifier,
          sellAmount,
          slippage: slippage ?? 99,
          providers: isPrivateSwap ? [AppConfig.privateProvider] : AppConfig.providers,
          ...(!isPrivateSwap && { streamingInterval: interval, streamingQuantity: quantity })
        },
        createAbortController(signal)
      )
    },
    placeholderData: previous => {
      const first = previous?.routes[0]
      if (!first || !isQuoteFor(first, assetFrom?.identifier, assetTo?.identifier)) return undefined
      if (isPrivateProvider(first.providers[0]) !== isPrivateSwap) return undefined
      return previous
    },
    enabled: !!(stealthReady && !valueFrom.eqValue(0) && assetFrom?.identifier && assetTo?.identifier && pairMatchesMode),
    retry: false,
    refetchOnMount: false
  })

  const routes = quoteBundle?.routes
  const newError = error instanceof USwapError ? resolveQuoteError(error) : error
  const ranked = useMemo(
    () =>
      routes?.length
        ? rankRoutes(routes, { mode: stealthOn ? 'stealth' : 'rate', preferNative: AppConfig.id === 'thorchain' && !isPrivateSwap })
        : undefined,
    [routes, stealthOn, isPrivateSwap]
  )
  const hide = !stealthReady || isLoading || isRefetching || isPlaceholderData || !!error
  const selected = hide ? undefined : ranked?.selected?.route

  return {
    isLoading: !stealthReady || isLoading || isRefetching,
    refetch,
    quote: selected,
    pricingQuote: error ? undefined : ranked?.selected?.route,
    ranked: hide ? undefined : ranked,
    stealth: stealthOn,
    setStealth,
    error: newError,
    haltedNotices: hide ? [] : (quoteBundle?.haltedNotices ?? [])
  }
}

export const isQuoteFor = (quote: QuoteResponseRoute, sellAsset?: string, buyAsset?: string) =>
  quote.sellAsset.toLowerCase() === sellAsset?.toLowerCase() && quote.buyAsset.toLowerCase() === buyAsset?.toLowerCase()

function createAbortController(signal: AbortSignal) {
  const controller = new AbortController()
  if (signal.aborted) {
    controller.abort()
  } else {
    signal.addEventListener('abort', () => controller.abort(), { once: true })
  }

  return controller
}
