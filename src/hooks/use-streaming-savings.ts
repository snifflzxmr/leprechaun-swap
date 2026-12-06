'use client'

import { useQuery } from '@tanstack/react-query'
import { AppConfig } from '@/config'
import { useAssetFrom, useAssetTo, useCustomInterval, useCustomQuantity, useSlippage, useSwap } from '@/hooks/use-swap'
import { useQuote } from '@/hooks/use-quote'
import { getQuotes } from '@/lib/api'
import { rankRoutes } from '@/lib/privacy-score'
import { streamingSavings, type StreamingSavings } from '@/lib/streaming-savings'
import { useIsLimitSwap } from '@/store/limit-swap-store'
import { useIsPrivateSwap } from '@/store/private-swap-store'
import { useStealthStore } from '@/store/stealth-store'
import { useSwapStore } from '@/store/swap-store'

export type StreamingQuoteState = {
  enabled: boolean
  on: boolean
  setOn: (on: boolean) => void
  loading: boolean
  unavailable: boolean
  savings: StreamingSavings | null
}

export function useStreamingQuote(): StreamingQuoteState {
  const streamingOn = useSwapStore(state => state.streaming !== false)
  const setStreaming = useSwapStore(state => state.setStreaming)
  const { valueFrom } = useSwap()
  const slippage = useSlippage()
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const customInterval = useCustomInterval()
  const customQuantity = useCustomQuantity()
  const isPrivateSwap = useIsPrivateSwap()
  const isLimitSwap = useIsLimitSwap()
  const stealthOn = useStealthStore(state => state.on)
  const { quote, isLoading: quoteLoading } = useQuote()

  const applies = !isPrivateSwap && !isLimitSwap && !!assetFrom?.identifier && !!assetTo?.identifier && !valueFrom.eqValue(0)
  const mainInterval = applies && !streamingOn ? 1 : customInterval
  const mainQuantity = applies && !streamingOn ? 1 : customQuantity
  const otherInterval = streamingOn ? 1 : customInterval
  const otherQuantity = streamingOn ? 1 : customQuantity
  const identical = mainInterval === otherInterval && mainQuantity === otherQuantity

  const comparison = useQuery({
    queryKey: [
      'quote-streaming-compare',
      valueFrom.toSignificant(),
      assetFrom?.identifier,
      assetTo?.identifier,
      slippage,
      otherInterval,
      otherQuantity
    ],
    queryFn: ({ signal }) => {
      if (!assetFrom?.identifier || !assetTo?.identifier) return []
      const controller = new AbortController()
      if (signal.aborted) controller.abort()
      else signal.addEventListener('abort', () => controller.abort(), { once: true })
      return getQuotes(
        {
          buyAsset: assetTo.identifier,
          sellAsset: assetFrom.identifier,
          sellAmount: valueFrom.toSignificant(),
          slippage: slippage ?? 99,
          providers: AppConfig.providers,
          streamingInterval: otherInterval,
          streamingQuantity: otherQuantity
        },
        controller
      )
    },
    enabled: applies && !identical,
    retry: false,
    refetchOnMount: false
  })

  const ranked = comparison.data?.length ? rankRoutes(comparison.data, { mode: stealthOn ? 'stealth' : 'rate' }) : undefined
  const otherAmount = ranked?.selected?.route.expectedBuyAmount
  const shown = quote?.expectedBuyAmount
  const savings = identical
    ? streamingSavings(shown, shown)
    : streamingSavings(streamingOn ? shown : otherAmount, streamingOn ? otherAmount : shown)

  return {
    enabled: applies,
    on: streamingOn,
    setOn: setStreaming,
    loading: applies && !identical && (quoteLoading || comparison.isLoading || comparison.isFetching),
    unavailable: applies && !identical && !comparison.isLoading && !comparison.isFetching && (!!comparison.error || !otherAmount),
    savings: applies && !quoteLoading && savings ? savings : null
  }
}
