import { useEffect, useMemo } from 'react'
import { RefetchOptions, useQuery } from '@tanstack/react-query'
import { USwapError } from '@tcswap/helpers'
import { QuoteResponseRoute } from '@tcswap/helpers/api'
import { AppConfig } from '@/config'
import { useAssetFrom, useAssetTo, useCustomInterval, useCustomQuantity, useSlippage, useSwap } from '@/hooks/use-swap'
import { getQuotes } from '@/lib/api'
import { resolveQuoteError } from '@/lib/errors'
import { rankRoutes, type RankedRoutes } from '@/lib/privacy-score'
import { isHoudiniProvider } from '@/lib/swap-helpers'
import { useIsPrivateSend, useIsPrivateSwap } from '@/store/private-swap-store'
import { useStealthStore } from '@/store/stealth-store'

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
}

export const useQuote = (): UseQuote => {
  const { valueFrom } = useSwap()
  const slippage = useSlippage()
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const customInterval = useCustomInterval()
  const customQuantity = useCustomQuantity()
  const isPrivateSwap = useIsPrivateSwap()
  const isPrivateSend = useIsPrivateSend()
  const stealthOn = useStealthStore(state => state.on)
  const stealthReady = useStealthStore(state => state.ready)
  const hydrateStealth = useStealthStore(state => state.hydrate)
  const setStealth = useStealthStore(state => state.setOn)

  useEffect(() => {
    hydrateStealth()
  }, [hydrateStealth])
  // Right after a tab/mode switch the pair lags a render behind (Swap fixes it in an effect); don't quote it.
  const pairMatchesMode = isPrivateSend === (!!assetFrom && assetFrom.identifier === assetTo?.identifier)

  const queryKey = [
    'quote',
    valueFrom.toSignificant(),
    assetFrom?.identifier,
    assetTo?.identifier,
    assetFrom?.chain,
    assetTo?.chain,
    slippage,
    customInterval,
    customQuantity,
    isPrivateSwap
  ]

  const {
    data: routes,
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
      return getQuotes(
        {
          buyAsset: assetTo.identifier,
          sellAsset: assetFrom.identifier,
          sellAmount: valueFrom.toSignificant(),
          slippage: slippage ?? 99,
          providers: isPrivateSwap ? [AppConfig.privateProvider] : AppConfig.providers,
          ...(!isPrivateSwap && { streamingInterval: customInterval, streamingQuantity: customQuantity })
        },
        createAbortController(signal)
      ).then(quotes => quotes)
    },
    placeholderData: previous => {
      const first = previous?.[0]
      if (!first || !isQuoteFor(first, assetFrom?.identifier, assetTo?.identifier)) return undefined
      if (isHoudiniProvider(first.providers[0]) !== isPrivateSwap) return undefined
      return previous
    },
    enabled: !!(stealthReady && !valueFrom.eqValue(0) && assetFrom?.identifier && assetTo?.identifier && pairMatchesMode),
    retry: false,
    refetchOnMount: false
  })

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
    error: newError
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
