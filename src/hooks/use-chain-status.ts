import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { buildChainStatus, unusableChains, type InboundRow } from '@/lib/chain-status'
import { getMayaInboundAddresses } from '@/lib/api'
import { getThorInboundAddresses } from '@/lib/thorchain-api'
import { useMimir } from '@/hooks/use-mimir'

const REFRESH_MS = 60_000

const asRows = (data: unknown): InboundRow[] => (Array.isArray(data) ? data : [])

export function useChainStatus() {
  const { mimir, mayaMimir, isLoading: mimirLoading } = useMimir()
  const thor = useQuery({
    queryKey: ['thor-inbound'],
    queryFn: getThorInboundAddresses,
    refetchOnWindowFocus: false,
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS
  })
  const maya = useQuery({
    queryKey: ['maya-inbound'],
    queryFn: getMayaInboundAddresses,
    refetchOnWindowFocus: false,
    staleTime: REFRESH_MS,
    refetchInterval: REFRESH_MS
  })

  const rows = useMemo(
    () =>
      buildChainStatus({
        thorMimir: mimir,
        mayaMimir,
        thorInbound: asRows(thor.data),
        mayaInbound: asRows(maya.data)
      }),
    [mimir, mayaMimir, thor.data, maya.data]
  )

  const unusable = useMemo(() => unusableChains(rows), [rows])

  return {
    rows,
    unusable,
    ready: !mimirLoading && !thor.isLoading && !maya.isLoading
  }
}
