// Coins in the homepage strip under the swap card. XMR is always shown.
// Whether it is a normal entry or a muted "soon" mark comes from xmrSwapsOffered,
// the same gate as the swap form (server flag, Available pool, inbound not halted).

export type MarqueeCoin = {
  ticker: string
  src: string
  soon: boolean
}

const COINS: readonly { ticker: string; src: string }[] = [
  { ticker: 'BTC', src: '/networks/btc.svg' },
  { ticker: 'ETH', src: '/networks/eth.svg' },
  { ticker: 'SOL', src: '/networks/sol.svg' },
  { ticker: 'LTC', src: '/networks/ltc.svg' },
  { ticker: 'DOGE', src: '/networks/doge.svg' },
  { ticker: 'BCH', src: '/networks/bch.svg' },
  { ticker: 'XRP', src: '/networks/xrp.svg' },
  { ticker: 'AVAX', src: '/networks/avax.svg' },
  { ticker: 'ADA', src: '/networks/ada.svg' },
  { ticker: 'ATOM', src: '/networks/gaia.svg' },
  { ticker: 'TRX', src: '/networks/tron.svg' },
  { ticker: 'NEAR', src: '/networks/near.svg' },
  { ticker: 'OP', src: '/networks/op.svg' },
  { ticker: 'ARB', src: '/networks/arb.svg' },
  { ticker: 'DASH', src: '/networks/dash.svg' },
  { ticker: 'ZEC', src: '/networks/zec.svg' }
]

export const XMR_LOGO = '/monero-symbol.svg'
export const XMR_SOON_LABEL = 'XMR, coming soon'
export const XMR_SOON_NOTE = 'XMR swaps arrive when THORChain opens its Monero pool'

/** XMR sits first so it is on screen before the strip scrolls. */
export function marqueeCoins(xmrLive: boolean): MarqueeCoin[] {
  const xmr: MarqueeCoin = { ticker: 'XMR', src: XMR_LOGO, soon: !xmrLive }
  return [xmr, ...COINS.map(coin => ({ ...coin, soon: false }))]
}
