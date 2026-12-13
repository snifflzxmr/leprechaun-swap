import { useQuery } from '@tanstack/react-query'
import { getMayaMimir, getMimir } from '@/lib/api'
import { scaleReferenceBlocks } from '@/lib/block-time'
import { useBlockTimeMs } from '@/hooks/use-block-time'
import { DEFAULT_LIMIT_SWAP_MAX_AGE, MIN_LIMIT_SWAP_MAX_AGE } from '@/lib/limit-swap'

// Mimir carries kill switches (halted chains, HALTMEMOLESS, ENABLEADVSWAPQUEUE) that gate what the
// UI offers, so it is polled every five minutes for the screens to react while open.
const MIMIR_REFRESH_MS = 5 * 60 * 1000

export const useMimir = () => {
  const { data: mimir, isLoading } = useQuery({
    queryKey: ['mimir'],
    queryFn: getMimir,
    refetchOnWindowFocus: false,
    staleTime: MIMIR_REFRESH_MS,
    refetchInterval: MIMIR_REFRESH_MS
  })

  const { data: mayaMimir, isLoading: isMayaLoading } = useQuery({
    queryKey: ['maya-mimir'],
    queryFn: getMayaMimir,
    refetchOnWindowFocus: false,
    staleTime: MIMIR_REFRESH_MS,
    refetchInterval: MIMIR_REFRESH_MS
  })

  return {
    mimir: mimir ?? ({} as Record<string, number>),
    mayaMimir: mayaMimir ?? ({} as Record<string, number>),
    isLoading: isLoading || isMayaLoading
  }
}

// THORChain can halt memoless swaps (the no-wallet deposit-channel flow) on its own, without
// halting trading on any chain, by raising HALTMEMOLESS.
export const useIsMemolessHalted = () => {
  const { mimir } = useMimir()

  return mimir['HALTMEMOLESS'] > 0
}

// THORChain expires a limit order `STREAMINGLIMITSWAPMAXAGE` blocks after it was placed, and
// ignores any longer expiry set in the memo, so the UI caps its own picker with the live value.
// Stored reference blocks (6s). The pause check stays in this unit: thornode
// scales the stored value with the block time, so a stored minute is still a
// minute of wall clock.
export const useLimitSwapMaxAge = () => {
  const { mimir } = useMimir()
  const maxAge = mimir['STREAMINGLIMITSWAPMAXAGE']

  return maxAge > 0 ? maxAge : DEFAULT_LIMIT_SWAP_MAX_AGE
}

// The same cap in blocks of the live interval. Memo intervals and the expiry
// picker count those blocks, and the chain rounds the stored cap up.
export const useLimitSwapMaxBlocks = () => scaleReferenceBlocks(useLimitSwapMaxAge(), useBlockTimeMs())

export const useIsLimitSwapPaused = () => useLimitSwapMaxAge() <= MIN_LIMIT_SWAP_MAX_AGE
