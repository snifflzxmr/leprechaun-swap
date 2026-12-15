import { useQuery } from '@tanstack/react-query'
import { isDeniedAssetId } from '@/lib/denied-assets'
import { getThorPools, ThorPool } from '@/lib/thorchain-api'

export const useThorPools = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['thor-pools'],
    queryFn: getThorPools,
    refetchOnWindowFocus: false,
    staleTime: 60 * 1000
  })

  const pools: ThorPool[] = data ?? []
  // New deposits follow the denylist. The full list stays so an existing position can still be withdrawn.
  const availablePools = pools.filter(p => p.status === 'Available' && !isDeniedAssetId(p.asset))

  return { pools, availablePools, isLoading }
}
