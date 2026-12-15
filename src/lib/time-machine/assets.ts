import { isDeniedAssetId, isDeniedChain } from '../denied-assets.ts'

// Assets the time machine can price. Swap slugs match useUrlParams: a native coin
// uses its ticker, and anything else uses the identifier the swap form already
// publishes (pair pages and the featured list). XMR is priced here and is not
// given a swap slug: this deploy does not swap Monero.

export type TimeAsset = {
  ticker: string
  name: string
  coingeckoId: string
  krakenPair: string | null
  bitfinexSymbol: string | null
  coinbaseProduct: string | null
  swapSlug: string | null
}

export const TIME_ASSETS: readonly TimeAsset[] = [
  { ticker: 'BTC', name: 'Bitcoin', coingeckoId: 'bitcoin', krakenPair: 'XBTUSD', bitfinexSymbol: 'tBTCUSD', coinbaseProduct: 'BTC-USD', swapSlug: 'BTC' },
  { ticker: 'ETH', name: 'Ether', coingeckoId: 'ethereum', krakenPair: 'ETHUSD', bitfinexSymbol: 'tETHUSD', coinbaseProduct: 'ETH-USD', swapSlug: 'ETH' },
  { ticker: 'XMR', name: 'Monero', coingeckoId: 'monero', krakenPair: 'XMRUSD', bitfinexSymbol: 'tXMRUSD', coinbaseProduct: null, swapSlug: null },
  { ticker: 'SOL', name: 'Solana', coingeckoId: 'solana', krakenPair: 'SOLUSD', bitfinexSymbol: 'tSOLUSD', coinbaseProduct: 'SOL-USD', swapSlug: 'SOL' },
  { ticker: 'LTC', name: 'Litecoin', coingeckoId: 'litecoin', krakenPair: 'LTCUSD', bitfinexSymbol: 'tLTCUSD', coinbaseProduct: 'LTC-USD', swapSlug: 'LTC' },
  { ticker: 'DOGE', name: 'Dogecoin', coingeckoId: 'dogecoin', krakenPair: 'XDGUSD', bitfinexSymbol: 'tDOGE:USD', coinbaseProduct: 'DOGE-USD', swapSlug: 'DOGE' },
  { ticker: 'BCH', name: 'Bitcoin Cash', coingeckoId: 'bitcoin-cash', krakenPair: 'BCHUSD', bitfinexSymbol: 'tBCHUSD', coinbaseProduct: 'BCH-USD', swapSlug: 'BCH' },
  { ticker: 'AVAX', name: 'Avalanche', coingeckoId: 'avalanche-2', krakenPair: 'AVAXUSD', bitfinexSymbol: 'tAVAX:USD', coinbaseProduct: 'AVAX-USD', swapSlug: 'AVAX' },
  { ticker: 'ATOM', name: 'Cosmos', coingeckoId: 'cosmos', krakenPair: 'ATOMUSD', bitfinexSymbol: null, coinbaseProduct: 'ATOM-USD', swapSlug: 'GAIA.ATOM' },
  { ticker: 'BNB', name: 'BNB', coingeckoId: 'binancecoin', krakenPair: 'BNBUSD', bitfinexSymbol: null, coinbaseProduct: 'BNB-USD', swapSlug: 'BSC.BNB' },
  { ticker: 'TRX', name: 'Tron', coingeckoId: 'tron', krakenPair: 'TRXUSD', bitfinexSymbol: 'tTRXUSD', coinbaseProduct: null, swapSlug: 'TRON.TRX' },
  { ticker: 'XRP', name: 'XRP', coingeckoId: 'ripple', krakenPair: 'XRPUSD', bitfinexSymbol: 'tXRPUSD', coinbaseProduct: 'XRP-USD', swapSlug: 'XRP' },
  { ticker: 'DASH', name: 'Dash', coingeckoId: 'dash', krakenPair: 'DASHUSD', bitfinexSymbol: 'tDSHUSD', coinbaseProduct: 'DASH-USD', swapSlug: 'DASH' },
  { ticker: 'RUNE', name: 'RUNE', coingeckoId: 'thorchain', krakenPair: 'RUNEUSD', bitfinexSymbol: null, coinbaseProduct: null, swapSlug: 'THOR.RUNE' },
  { ticker: 'POL', name: 'POL', coingeckoId: 'polygon-ecosystem-token', krakenPair: 'POLUSD', bitfinexSymbol: 'tPOLUSD', coinbaseProduct: 'POL-USD', swapSlug: 'POL' },
  { ticker: 'BERA', name: 'BERA', coingeckoId: 'berachain-bera', krakenPair: 'BERAUSD', bitfinexSymbol: null, coinbaseProduct: 'BERA-USD', swapSlug: 'BERA' },
  { ticker: 'USDC', name: 'USDC', coingeckoId: 'usd-coin', krakenPair: 'USDCUSD', bitfinexSymbol: 'tUDCUSD', coinbaseProduct: null, swapSlug: 'ETH.USDC' },
  { ticker: 'USDT', name: 'USDT', coingeckoId: 'tether', krakenPair: 'USDTUSD', bitfinexSymbol: 'tUSTUSD', coinbaseProduct: 'USDT-USD', swapSlug: 'ETH.USDT' }
]

const BY_TICKER = new Map(TIME_ASSETS.map(asset => [asset.ticker, asset]))

export function findTimeAsset(ticker: string | null | undefined): TimeAsset | null {
  if (!ticker) return null
  return BY_TICKER.get(ticker.trim().toUpperCase()) ?? null
}

/** A link to the swap form, or null when this site cannot swap the pair. */
export function swapPath(from: TimeAsset, to: TimeAsset): string | null {
  if (!from.swapSlug || !to.swapSlug) return null
  if (from.ticker === 'XMR' || to.ticker === 'XMR') return null
  if (isDeniedChain(from.ticker) || isDeniedChain(to.ticker) || isDeniedAssetId(from.swapSlug) || isDeniedAssetId(to.swapSlug)) return null
  if (from.swapSlug === to.swapSlug) return null
  return `/sell-${from.swapSlug}-buy-${to.swapSlug}`
}
