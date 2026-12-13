import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getMimir } from '@/lib/api'
import { blockTimeMsFromMimir, blockTimeMsFromValue, rescaleBlockCount } from '@/lib/block-time'
import { getThorNetwork } from '@/lib/thorchain-api'

// A block-time vote takes effect over a churn, so this refreshes on the same
// five-minute cadence as mimir. react-query keeps the last successful network
// document if a later read fails; until the first success the callers below
// use mimir, then 6 seconds.
const BLOCK_TIME_REFRESH_MS = 5 * 60 * 1000

const refresh = {
  refetchOnWindowFocus: false,
  staleTime: BLOCK_TIME_REFRESH_MS,
  refetchInterval: BLOCK_TIME_REFRESH_MS
} as const

export function useThorNetworkQuery() {
  return useQuery({
    queryKey: ['thor-network'],
    queryFn: getThorNetwork,
    ...refresh
  })
}

export function useBlockTimeMs(): number {
  const network = useThorNetworkQuery()
  // Same cache key as useMimir, so a page that already polls mimir does not
  // send a second request. BLOCKTIMEMS is the voted target, used only when
  // /thorchain/network did not report a live block_time_ms.
  const mimir = useQuery({
    queryKey: ['mimir'],
    queryFn: getMimir,
    ...refresh
  })
  const reported = blockTimeMsFromValue(network.data?.block_time_ms)
  if (reported != null) return reported
  return blockTimeMsFromMimir(mimir.data)
}

// A chosen expiry is a wall-clock duration stored as a block count. When the
// interval we know about changes, keep that duration instead of the old count.
export function useLiveBlockCount(count: number | undefined, setCount: (next: number) => void): number {
  const blockTimeMs = useBlockTimeMs()
  const previous = useRef(blockTimeMs)

  useEffect(() => {
    const from = previous.current
    previous.current = blockTimeMs
    // 0 is the unset store value, not a duration the user picked.
    if (from === blockTimeMs || count === undefined || count <= 0) return
    setCount(rescaleBlockCount(count, from, blockTimeMs))
  }, [blockTimeMs, count, setCount])

  return blockTimeMs
}
