import { useQuery } from '@tanstack/react-query'
import { type MemolessAsset, USwapApi } from '@tcswap/helpers/api'
import { ensureAggregatorClient } from '@/lib/aggregator'
import { isDeniedEntry } from '@/lib/denied-assets'

export const useMemolessAssets = (): { assets: MemolessAsset[] | undefined; isLoading: boolean } => {
  const { data, isLoading } = useQuery({
    queryKey: ['memoless-assets'],
    queryFn: async () => {
      ensureAggregatorClient()
      return USwapApi.getMemolessAssets()
        .then(data => data.assets)
        .then(assets => assets.filter((asset: any) => asset.status === 'Available' && !isDeniedEntry(asset)))
    },
    refetchOnMount: false,
    refetchOnWindowFocus: false
  })

  return { assets: data, isLoading }
}
