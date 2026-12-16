// Coins in the homepage strip under the swap card. XMR is always shown.
// While native THORChain XMR is off, the strip links to the Private tab instead of a "soon" mark.

import { XMR_PRIVATE_BADGE, XMR_PRIVATE_HREF, XMR_PRIVATE_NOTE } from '@/lib/xmr-private'

export type MarqueeCoin = {
  ticker: string
  src: string
  /** Set when native XMR is off. The coin links to a private swap rather than sitting muted. */
  privateSwap: boolean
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
  { ticker: 'DASH', src: '/networks/dash.svg' }
]

export const XMR_LOGO = '/monero-symbol.svg'
export const XMR_PRIVATE_LABEL = XMR_PRIVATE_BADGE
export const XMR_PRIVATE_STRIP_NOTE = XMR_PRIVATE_NOTE
export const XMR_PRIVATE_STRIP_HREF = XMR_PRIVATE_HREF

/** XMR sits first so it is on screen before the strip scrolls. */
export function marqueeCoins(xmrLive: boolean): MarqueeCoin[] {
  const xmr: MarqueeCoin = { ticker: 'XMR', src: XMR_LOGO, privateSwap: !xmrLive }
  return [xmr, ...COINS.map(coin => ({ ...coin, privateSwap: false }))]
}
