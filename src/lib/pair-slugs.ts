import { isDeniedAssetId, isDeniedChain } from './denied-assets.ts'

// Compact index for the swap form. The long landing-page copy stays in
// pair-pages.ts so the homepage bundle does not have to carry it.
export type PairRoute = {
  slug: string
  sell: string
  buy: string
  private: boolean
}

export const PAIR_ROUTES: readonly PairRoute[] = [
  { slug: 'btc-to-xmr', sell: 'BTC', buy: 'XMR', private: true },
  { slug: 'eth-to-xmr', sell: 'ETH', buy: 'XMR', private: true },
  { slug: 'sol-to-xmr', sell: 'SOL', buy: 'XMR', private: true },
  { slug: 'ltc-to-xmr', sell: 'LTC', buy: 'XMR', private: true },
  { slug: 'usdt-to-xmr', sell: 'ETH.USDT', buy: 'XMR', private: true },
  { slug: 'usdc-to-xmr', sell: 'ETH.USDC', buy: 'XMR', private: true },
  { slug: 'xmr-to-btc', sell: 'XMR', buy: 'BTC', private: true },
  { slug: 'xmr-to-eth', sell: 'XMR', buy: 'ETH', private: true },
  { slug: 'xmr-to-sol', sell: 'XMR', buy: 'SOL', private: true },
  { slug: 'xmr-to-ltc', sell: 'XMR', buy: 'LTC', private: true },
  { slug: 'btc-to-eth', sell: 'BTC', buy: 'ETH', private: false },
  { slug: 'eth-to-btc', sell: 'ETH', buy: 'BTC', private: false },
  { slug: 'btc-to-sol', sell: 'BTC', buy: 'SOL', private: false },
  { slug: 'sol-to-btc', sell: 'SOL', buy: 'BTC', private: false },
  { slug: 'btc-to-usdc', sell: 'BTC', buy: 'ETH.USDC', private: false },
  { slug: 'eth-to-usdc', sell: 'ETH', buy: 'ETH.USDC', private: false },
  { slug: 'usdc-to-eth', sell: 'ETH.USDC', buy: 'ETH', private: false },
  { slug: 'btc-to-usdt', sell: 'BTC', buy: 'ETH.USDT', private: false },
  { slug: 'eth-to-usdt', sell: 'ETH', buy: 'ETH.USDT', private: false },
  { slug: 'btc-to-ltc', sell: 'BTC', buy: 'LTC', private: false },
  { slug: 'ltc-to-btc', sell: 'LTC', buy: 'BTC', private: false },
  { slug: 'ltc-to-eth', sell: 'LTC', buy: 'ETH', private: false },
  { slug: 'btc-to-doge', sell: 'BTC', buy: 'DOGE', private: false },
  { slug: 'doge-to-ltc', sell: 'DOGE', buy: 'LTC', private: false },
  { slug: 'btc-to-bch', sell: 'BTC', buy: 'BCH', private: false },
  { slug: 'bch-to-eth', sell: 'BCH', buy: 'ETH', private: false },
  { slug: 'btc-to-rune', sell: 'BTC', buy: 'THOR.RUNE', private: false },
  { slug: 'rune-to-btc', sell: 'THOR.RUNE', buy: 'BTC', private: false },
  { slug: 'sol-to-usdc', sell: 'SOL', buy: 'ETH.USDC', private: false }
]

const bySlug = new Map(PAIR_ROUTES.map(route => [route.slug, route]))

export function isDeniedPairSlug(slug: string): boolean {
  return slug
    .trim()
    .split(/-to-/i)
    .some(part => isDeniedChain(part) || isDeniedAssetId(part))
}

export function pairRouteBySlug(slug: string): PairRoute | undefined {
  if (!slug || isDeniedPairSlug(slug)) return undefined
  return bySlug.get(slug)
}

export function pairRouteFromPathname(pathname: string): PairRoute | undefined {
  if (!pathname.startsWith('/swap/')) return undefined
  const slug = decodeURIComponent(pathname.slice('/swap/'.length))
  if (!slug || slug.includes('/')) return undefined
  return pairRouteBySlug(slug)
}
