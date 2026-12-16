// Coins in the homepage strip under the swap card. XMR is always shown.
// While native THORChain XMR is off, the strip links to the Private tab instead of a "soon" mark.
// ZANO is private-tab only, so it always uses that same link treatment.

import { XMR_PRIVATE_BADGE, XMR_PRIVATE_HREF, XMR_PRIVATE_NOTE } from '@/lib/xmr-private'

export type MarqueeCoin = {
  ticker: string
  src: string
  /** The coin links to a private swap rather than sitting as a native asset. */
  privateSwap: boolean
  href?: string
  label?: string
  note?: string
}

export const ZANO_LOGO = '/networks/zano.svg'
export const ZANO_PRIVATE_HREF = '/sell-BTC-buy-ZANO?private=true'
export const ZANO_PRIVATE_LABEL = 'ZANO · Private swaps'
export const ZANO_PRIVATE_NOTE =
  'Available now on the Private tab, through third-party exchanges that kyc.rip rates no-KYC and no-logs. This is not a THORChain swap.'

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

/** XMR sits first so it is on screen before the strip scrolls. ZANO follows it. */
export function marqueeCoins(xmrLive: boolean): MarqueeCoin[] {
  const xmr: MarqueeCoin = {
    ticker: 'XMR',
    src: XMR_LOGO,
    privateSwap: !xmrLive,
    href: XMR_PRIVATE_STRIP_HREF,
    label: XMR_PRIVATE_LABEL,
    note: XMR_PRIVATE_STRIP_NOTE
  }
  const zano: MarqueeCoin = {
    ticker: 'ZANO',
    src: ZANO_LOGO,
    privateSwap: true,
    href: ZANO_PRIVATE_HREF,
    label: ZANO_PRIVATE_LABEL,
    note: ZANO_PRIVATE_NOTE
  }
  return [xmr, zano, ...COINS.map(coin => ({ ...coin, privateSwap: false }))]
}
