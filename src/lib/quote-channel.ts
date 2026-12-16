import { isPrivateProvider } from '@/lib/private-provider'
import { quoteNeedsXmrPath } from '@/lib/xmr'

export type QuoteChannel = 'private' | 'xmr' | 'aggregator'

// A private quote is decided first, so XMR on that tab stays on kyc.rip.
// The THORChain XMR path is only for a quote that is not private.
export function selectQuoteChannel(
  sell: string | null | undefined,
  buy: string | null | undefined,
  providers: readonly string[] | undefined
): QuoteChannel {
  if (providers?.length === 1 && isPrivateProvider(providers[0])) return 'private'
  if (quoteNeedsXmrPath(sell, buy)) return 'xmr'
  return 'aggregator'
}
