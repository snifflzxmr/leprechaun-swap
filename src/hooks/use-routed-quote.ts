import { useQuery } from '@tanstack/react-query'
import { useAssetFrom, useAssetTo, useSwap } from '@/hooks/use-swap'
import { useQuote } from '@/hooks/use-quote'
import { useIsLimitSwap, useIsPrivateSwap } from '@/store/limit-swap-store'
import { isHaltedQuoteMessage } from '@/lib/halted-quote'
import { familiesOfAsset, type DiscoverResult, type HopQuote, type RoutedQuote } from '@/lib/routed-swap'

type UseRoutedQuote = {
  quote?: RoutedQuote
  error?: string
  isLoading: boolean
  refetch: () => void
}

async function fetchDiscover(body: Record<string, unknown>, signal?: AbortSignal): Promise<DiscoverResult> {
  const response = await fetch('/api/routed/discover', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal
  })
  const data = (await response.json().catch(() => null)) as DiscoverResult | { error?: string } | null
  if (!data || typeof data !== 'object') throw new Error('No route is available for this pair right now.')
  if ('ok' in data) return data
  throw new Error(data.error || 'No route is available for this pair right now.')
}

export const useRoutedQuote = (): UseRoutedQuote => {
  const { quote, isLoading: directLoading, error: directError } = useQuote()
  const { amountFrom, valueFrom } = useSwap()
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const isPrivateSwap = useIsPrivateSwap()
  const isLimitSwap = useIsLimitSwap()

  const sellFamilies = assetFrom ? familiesOfAsset({ identifier: assetFrom.identifier, chain: assetFrom.chain, ticker: assetFrom.ticker, providers: assetFrom.providers }) : []
  const buyFamilies = assetTo ? familiesOfAsset({ identifier: assetTo.identifier, chain: assetTo.chain, ticker: assetTo.ticker, providers: assetTo.providers }) : []
  const crossProtocol = sellFamilies.length > 0 && buyFamilies.length > 0 && !sellFamilies.some(family => buyFamilies.includes(family))
  const directHalted = !!directError && isHaltedQuoteMessage(directError.message)
  const enabled =
    !isPrivateSwap &&
    !isLimitSwap &&
    !directLoading &&
    !quote &&
    !!directError &&
    (crossProtocol || directHalted) &&
    !valueFrom.eqValue(0) &&
    !!assetFrom?.identifier &&
    !!assetTo?.identifier

  const query = useQuery({
    queryKey: ['routed-quote', amountFrom, assetFrom?.identifier, assetTo?.identifier],
    queryFn: ({ signal }) =>
      fetchDiscover(
        {
          sellAsset: assetFrom!.identifier,
          buyAsset: assetTo!.identifier,
          sellAmount: amountFrom,
          sellTicker: assetFrom!.ticker,
          buyTicker: assetTo!.ticker
        },
        signal
      ),
    enabled,
    retry: false,
    refetchOnMount: false
  })

  const result = query.data
  return {
    quote: result?.ok ? result.quote : undefined,
    error: result && !result.ok ? result.error : query.error instanceof Error ? query.error.message : undefined,
    isLoading: enabled && (query.isLoading || query.isFetching),
    refetch: () => {
      void query.refetch()
    }
  }
}

export async function fetchRoutedHopQuote(body: {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  destinationAddress?: string
  refundAddress?: string
  sourceAddress?: string
  providers?: string[]
}): Promise<HopQuote> {
  const response = await fetch('/api/routed/quote', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })
  const data = (await response.json().catch(() => null)) as { quote?: HopQuote; error?: string } | null
  if (!response.ok || !data?.quote) {
    throw new Error(data?.error || 'This hop could not be quoted.')
  }
  return data.quote
}
