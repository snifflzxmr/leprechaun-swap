import type { Currency } from '@/lib/signals/profiles'

export const SIGNAL_ASSET_IDS = ['xmr', 'btc'] as const
export type SignalAssetId = (typeof SIGNAL_ASSET_IDS)[number]

export function parseSignalAsset(value: string | null | undefined): SignalAssetId | null {
  if (value === 'xmr' || value === 'btc') return value
  return null
}

export type SignalAsset = {
  id: SignalAssetId
  ticker: string
  name: string
  pagePath: string
  nojsPath: string
  cardPath: string
  storagePrefix: string
  currencies: readonly Currency[]
  /** Page mark. SVG for Bitcoin, the press-kit PNG for Monero. */
  logo: string
  /** Raster used by the share-card image. */
  cardLogo: string
  /** Plasma spark. Monero orange on XMR, Bitcoin orange on BTC. Forest stays the site palette. */
  plasmaSpark: string
  /** Pair named in the counted hit-rate sentence. */
  pairLabel: string
  loading: string
  quoteLabel: (quote: string) => string
  planner: string
  heldLabel: string
  heldDetail: (amount: string) => string
  threat: string
  newsHeading: string
  /** Second disclaimer line in copied share text. */
  shareCannot: string
  fileSlug: string
  cardKicker: string
  cardFoot: string
  nojsTrace: string
  nojsLede: string
  nojsDisclaimer: string
  nojsTitle: string
  nojsDescription: string
  pageTitle: string
  pageDescription: string
  ogTitle: string
  switchHref: string
  switchLabel: string
  newsMiss: string
  krakenMiss: string
  currencyError: string
}

const XMR_CURRENCIES = ['usd', 'eur', 'gbp', 'btc'] as const satisfies readonly Currency[]
const BTC_CURRENCIES = ['usd', 'eur', 'gbp'] as const satisfies readonly Currency[]

export const SIGNAL_ASSETS: Record<SignalAssetId, SignalAsset> = {
  xmr: {
    id: 'xmr',
    ticker: 'XMR',
    name: 'Monero',
    pagePath: '/signals',
    nojsPath: '/nojs/signals',
    cardPath: '/signals/card',
    storagePrefix: 'leprechaun.signals.',
    currencies: XMR_CURRENCIES,
    logo: '/monero-symbol.png',
    cardLogo: 'public/monero-symbol.png',
    plasmaSpark: '#ff6600',
    pairLabel: 'XMR-USD',
    loading: 'Loading the public XMR market…',
    quoteLabel: quote => `XMR / ${quote}`,
    planner:
      'Spot only. No leverage and no borrowed funds. Amounts stay on this device and are not sent with the price request. Leprechaun Swap cannot buy or sell XMR for you.',
    heldLabel: 'XMR already held',
    heldDetail: amount => `${amount} XMR at the last price.`,
    threat: 'This does not trace coins. Monero transfers are not traced here, and this watch does not claim they are.',
    newsHeading: 'Monero news',
    shareCannot: 'Leprechaun Swap cannot swap XMR.',
    fileSlug: 'xmr-signal',
    cardKicker: 'XMR SIGNALS',
    cardFoot: 'leprechaunswap.io/signals',
    nojsTrace: 'Headlines and market stats only. This page does not trace Monero.',
    nojsLede: 'A server-rendered reading of the public Monero price. No script, no account, no holdings on this page.',
    nojsDisclaimer:
      'Educational only. This is not financial advice, not a recommendation, and not a promise that a price will rise or fall. The snapshot uses the normal risk profile. Leprechaun Swap cannot swap XMR.',
    nojsTitle: 'XMR signals — Leprechaun Swap',
    nojsDescription: 'Educational Monero signal snapshot. Not financial advice. Leprechaun Swap cannot swap XMR.',
    pageTitle: 'XMR signals',
    pageDescription: 'An educational Monero reading from public prices. Not financial advice, and Leprechaun Swap cannot swap XMR.',
    ogTitle: 'XMR signals — educational, not advice',
    switchHref: '/signals/btc',
    switchLabel: 'Bitcoin signals',
    newsMiss: 'Monero news feeds did not answer. No headlines are invented.',
    krakenMiss: 'Kraken has no XMR pair for this currency',
    currencyError: 'Use usd, eur, gbp, or btc.'
  },
  btc: {
    id: 'btc',
    ticker: 'BTC',
    name: 'Bitcoin',
    pagePath: '/signals/btc',
    nojsPath: '/nojs/signals/btc',
    cardPath: '/signals/btc/card',
    storagePrefix: 'leprechaun.signals.btc.',
    currencies: BTC_CURRENCIES,
    logo: '/bitcoin-symbol.svg',
    cardLogo: 'public/bitcoin-symbol.png',
    plasmaSpark: '#F7931A',
    pairLabel: 'BTC-USD',
    loading: 'Loading the public BTC market…',
    quoteLabel: quote => `BTC / ${quote}`,
    planner:
      'Spot only. No leverage and no borrowed funds. Amounts stay on this device and are not sent with the price request. This page does not place an order.',
    heldLabel: 'BTC already held',
    heldDetail: amount => `${amount} BTC at the last price.`,
    threat: 'This does not trace coins. Bitcoin transfers are not traced here, and this watch does not claim they are.',
    newsHeading: 'Bitcoin news',
    shareCannot: 'This page does not place an order.',
    fileSlug: 'btc-signal',
    cardKicker: 'BTC SIGNALS',
    cardFoot: 'leprechaunswap.io/signals/btc',
    nojsTrace: 'Headlines and market stats only. This page does not trace Bitcoin.',
    nojsLede: 'A server-rendered reading of the public Bitcoin price. No script, no account, no holdings on this page.',
    nojsDisclaimer:
      'Educational only. This is not financial advice, not a recommendation, and not a promise that a price will rise or fall. The snapshot uses the normal risk profile. This page does not place an order.',
    nojsTitle: 'BTC signals — Leprechaun Swap',
    nojsDescription: 'Educational Bitcoin signal snapshot. Not financial advice. This page does not place an order.',
    pageTitle: 'BTC signals',
    pageDescription: 'An educational Bitcoin reading from public prices. Not financial advice. This page does not place an order.',
    ogTitle: 'BTC signals — educational, not advice',
    switchHref: '/signals',
    switchLabel: 'Monero signals',
    newsMiss: 'Bitcoin news feeds did not answer. No headlines are invented.',
    krakenMiss: 'Kraken has no BTC pair for this currency',
    currencyError: 'Use usd, eur, or gbp.'
  }
}

export function signalAsset(id: SignalAssetId = 'xmr'): SignalAsset {
  return SIGNAL_ASSETS[id]
}

export function assetAllowsCurrency(id: SignalAssetId, currency: Currency): boolean {
  return signalAsset(id).currencies.includes(currency)
}
