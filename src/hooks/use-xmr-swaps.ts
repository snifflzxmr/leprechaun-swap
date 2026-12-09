'use client'

import { useQuery } from '@tanstack/react-query'

// The server decides. While the answer is in flight the form treats XMR as off,
// so a closed flag never paints Monero and then hides it.
export function useXmrSwapsEnabled(): boolean {
  const { data } = useQuery({
    queryKey: ['xmr-swaps-enabled'],
    queryFn: async () => {
      const res = await fetch('/api/xmr-swaps')
      if (!res.ok) return false
      const body = (await res.json()) as { enabled?: unknown }
      return body.enabled === true
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false
  })
  return data === true
}
