import { ZANO_PRIVATE_HREF } from '@/lib/coin-marquee'
import type { Currency } from '@/lib/signals/profiles'

/**
 * Native gas coins with a THORChain pool, plus Monero and Zano.
 * Zano is on the Private tab through kyc.rip. It is not a THORChain pool.
 * ZEC is omitted on purpose. Tokens and stablecoins are omitted.
 * Base is Ether's price under its own page, because BASE.ETH is Ether.
 * Order: Monero, Zano, Bitcoin, then the site's usual chain order.
 */
export const SIGNAL_ASSET_IDS = ['xmr', 'zano', 'btc', 'eth', 'ltc', 'bch', 'doge', 'avax', 'bnb', 'atom', 'rune', 'xrp', 'sol', 'trx', 'base'] as const
export type SignalAssetId = (typeof SIGNAL_ASSET_IDS)[number]

export function parseSignalAsset(value: string | null | undefined): SignalAssetId | null {
  if (!value) return null
  return (SIGNAL_ASSET_IDS as readonly string[]).includes(value) ? (value as SignalAssetId) : null
}

export type SignalFeed = { source: string; url: string }

export type SignalAsset = {
  id: SignalAssetId
  ticker: string
  name: string
  pagePath: string
  nojsPath: string
  cardPath: string
  storagePrefix: string
  currencies: readonly Currency[]
  /** Page mark. SVG for Bitcoin, the press-kit PNG for Monero, a local mark for the rest. */
  logo: string
  /** Raster used by the share-card image. */
  cardLogo: string
  /** Plasma spark. Forest stays the site palette. */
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
  /** CoinGecko coin id. Public market chart, no API key. */
  geckoId: string
  /** Kraken OHLC altnames. A missing quote falls back to CoinGecko. */
  pairs: Partial<Record<Currency, string>>
  /** Official feeds. Empty means the page hides the news block. */
  feeds: readonly SignalFeed[]
  /**
   * Read this coin's price instead. Base uses Ether, so the two pages share one fetch.
   */
  priceAs?: SignalAssetId
  /** Use this coin's hit-rate table. Base uses the Ether fit. */
  calibrateAs?: SignalAssetId
  /** Swap form for this coin. Absent when the page should not offer a swap. */
  swapHref?: string
  swapLabel?: string
}

const XMR_CURRENCIES = ['usd', 'eur', 'gbp', 'btc'] as const satisfies readonly Currency[]
const BTC_CURRENCIES = ['usd', 'eur', 'gbp'] as const satisfies readonly Currency[]
const LISTED_CURRENCIES = ['usd', 'eur', 'gbp', 'btc'] as const satisfies readonly Currency[]

const SPOT_PLANNER =
  'Spot only. No leverage and no borrowed funds. Amounts stay on this device and are not sent with the price request. This page does not place an order.'
const SPOT_DISCLAIMER =
  'Educational only. This is not financial advice, not a recommendation, and not a promise that a price will rise or fall. The snapshot uses the normal risk profile. This page does not place an order.'

function listed(input: {
  id: SignalAssetId
  ticker: string
  name: string
  geckoId: string
  pairs: Partial<Record<Currency, string>>
  plasmaSpark: string
  feeds: readonly SignalFeed[]
  priceAs?: SignalAssetId
  calibrateAs?: SignalAssetId
}): SignalAsset {
  const { id, ticker, name } = input
  return {
    id,
    ticker,
    name,
    pagePath: `/signals/${id}`,
    nojsPath: `/nojs/signals/${id}`,
    cardPath: `/signals/${id}/card`,
    storagePrefix: `leprechaun.signals.${id}.`,
    currencies: LISTED_CURRENCIES,
    logo: `/signals/${id}.svg`,
    cardLogo: `public/signals/${id}.png`,
    plasmaSpark: input.plasmaSpark,
    pairLabel: `${ticker}-USD`,
    loading: `Loading the public ${ticker} market…`,
    quoteLabel: quote => `${ticker} / ${quote}`,
    planner: SPOT_PLANNER,
    heldLabel: `${ticker} already held`,
    heldDetail: amount => `${amount} ${ticker} at the last price.`,
    threat: `This does not trace coins. ${name} transfers are not traced here, and this watch does not claim they are.`,
    newsHeading: `${name} news`,
    shareCannot: 'This page does not place an order.',
    fileSlug: `${id}-signal`,
    cardKicker: `${ticker} SIGNALS`,
    cardFoot: `leprechaunswap.io/signals/${id}`,
    nojsTrace: `Headlines and market stats only. This page does not trace ${name}.`,
    nojsLede: `A server-rendered reading of the public ${name} price. No script, no account, no holdings on this page.`,
    nojsDisclaimer: SPOT_DISCLAIMER,
    nojsTitle: `${ticker} signals — Leprechaun Swap`,
    nojsDescription: `Educational ${name} signal snapshot. Not financial advice. This page does not place an order.`,
    pageTitle: `${ticker} signals`,
    pageDescription: `An educational ${name} reading from public prices. Not financial advice. This page does not place an order.`,
    ogTitle: `${ticker} signals — educational, not advice`,
    switchHref: '/signals',
    switchLabel: 'Monero signals',
    newsMiss: input.feeds.length ? `${name} news feeds did not answer. No headlines are invented.` : '',
    krakenMiss: `Kraken has no ${ticker} pair for this currency`,
    currencyError: 'Use usd, eur, gbp, or btc.',
    geckoId: input.geckoId,
    pairs: input.pairs,
    feeds: input.feeds,
    priceAs: input.priceAs,
    calibrateAs: input.calibrateAs
  }
}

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
    currencyError: 'Use usd, eur, gbp, or btc.',
    geckoId: 'monero',
    pairs: { usd: 'XMRUSD', eur: 'XMREUR', btc: 'XMRXBT' },
    feeds: [
      { source: 'getmonero.org', url: 'https://www.getmonero.org/feed.xml' },
      { source: 'Monero Observer', url: 'https://monero.observer/feed-mini.xml' },
      { source: 'Revuo Monero', url: 'https://revuo-xmr.com/atom.xml' }
    ]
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
    currencyError: 'Use usd, eur, or gbp.',
    geckoId: 'bitcoin',
    pairs: { usd: 'XBTUSD', eur: 'XBTEUR', gbp: 'XBTGBP' },
    feeds: [
      { source: 'Bitcoin Core', url: 'https://bitcoincore.org/en/rss.xml' },
      { source: 'Bitcoin Optech', url: 'https://bitcoinops.org/feed.xml' },
      { source: 'Bitcoin Core releases', url: 'https://github.com/bitcoin/bitcoin/releases.atom' }
    ]
  },
  eth: listed({
    id: 'eth',
    ticker: 'ETH',
    name: 'Ether',
    geckoId: 'ethereum',
    pairs: { usd: 'ETHUSD', eur: 'ETHEUR', gbp: 'ETHGBP', btc: 'ETHXBT' },
    plasmaSpark: '#627EEA',
    feeds: [
      { source: 'Ethereum blog', url: 'https://blog.ethereum.org/feed.xml' },
      { source: 'Go Ethereum releases', url: 'https://github.com/ethereum/go-ethereum/releases.atom' }
    ]
  }),
  ltc: listed({
    id: 'ltc',
    ticker: 'LTC',
    name: 'Litecoin',
    geckoId: 'litecoin',
    pairs: { usd: 'LTCUSD', eur: 'LTCEUR', gbp: 'LTCGBP', btc: 'LTCXBT' },
    plasmaSpark: '#345D9D',
    feeds: [{ source: 'Litecoin Core releases', url: 'https://github.com/litecoin-project/litecoin/releases.atom' }]
  }),
  bch: listed({
    id: 'bch',
    ticker: 'BCH',
    name: 'Bitcoin Cash',
    geckoId: 'bitcoin-cash',
    pairs: { usd: 'BCHUSD', eur: 'BCHEUR', gbp: 'BCHGBP', btc: 'BCHXBT' },
    plasmaSpark: '#8DC351',
    feeds: [{ source: 'Bitcoin Cash Node releases', url: 'https://github.com/bitcoin-cash-node/bitcoin-cash-node/releases.atom' }]
  }),
  doge: listed({
    id: 'doge',
    ticker: 'DOGE',
    name: 'Dogecoin',
    geckoId: 'dogecoin',
    pairs: { usd: 'XDGUSD', eur: 'XDGEUR', gbp: 'XDGGBP', btc: 'XDGXBT' },
    plasmaSpark: '#C3A634',
    feeds: [{ source: 'Dogecoin Core releases', url: 'https://github.com/dogecoin/dogecoin/releases.atom' }]
  }),
  avax: listed({
    id: 'avax',
    ticker: 'AVAX',
    name: 'Avalanche',
    geckoId: 'avalanche-2',
    pairs: { usd: 'AVAXUSD', eur: 'AVAXEUR' },
    plasmaSpark: '#E84142',
    feeds: [{ source: 'AvalancheGo releases', url: 'https://github.com/ava-labs/avalanchego/releases.atom' }]
  }),
  bnb: listed({
    id: 'bnb',
    ticker: 'BNB',
    name: 'BNB',
    geckoId: 'binancecoin',
    pairs: { usd: 'BNBUSD', eur: 'BNBEUR' },
    plasmaSpark: '#F3BA2F',
    feeds: [{ source: 'BNB Smart Chain releases', url: 'https://github.com/bnb-chain/bsc/releases.atom' }]
  }),
  atom: listed({
    id: 'atom',
    ticker: 'ATOM',
    name: 'Cosmos',
    geckoId: 'cosmos',
    pairs: { usd: 'ATOMUSD', eur: 'ATOMEUR', gbp: 'ATOMGBP', btc: 'ATOMXBT' },
    plasmaSpark: '#8E93AD',
    feeds: [{ source: 'Cosmos Gaia releases', url: 'https://github.com/cosmos/gaia/releases.atom' }]
  }),
  rune: listed({
    id: 'rune',
    ticker: 'RUNE',
    name: 'RUNE',
    geckoId: 'thorchain',
    pairs: { usd: 'RUNEUSD', eur: 'RUNEEUR' },
    plasmaSpark: '#33FF99',
    feeds: [{ source: 'THORChain releases', url: 'https://gitlab.com/thorchain/thornode/-/releases.atom' }]
  }),
  xrp: listed({
    id: 'xrp',
    ticker: 'XRP',
    name: 'XRP',
    geckoId: 'ripple',
    pairs: { usd: 'XRPUSD', eur: 'XRPEUR', gbp: 'XRPGBP', btc: 'XRPXBT' },
    plasmaSpark: '#8B939E',
    feeds: [{ source: 'rippled releases', url: 'https://github.com/XRPLF/rippled/releases.atom' }]
  }),
  sol: listed({
    id: 'sol',
    ticker: 'SOL',
    name: 'Solana',
    geckoId: 'solana',
    pairs: { usd: 'SOLUSD', eur: 'SOLEUR', gbp: 'SOLGBP', btc: 'SOLXBT' },
    plasmaSpark: '#14F195',
    feeds: [{ source: 'Agave releases', url: 'https://github.com/anza-xyz/agave/releases.atom' }]
  }),
  trx: listed({
    id: 'trx',
    ticker: 'TRX',
    name: 'Tron',
    geckoId: 'tron',
    pairs: { usd: 'TRXUSD', eur: 'TRXEUR', btc: 'TRXXBT' },
    plasmaSpark: '#EF0027',
    feeds: [{ source: 'java-tron releases', url: 'https://github.com/tronprotocol/java-tron/releases.atom' }]
  }),
  zano: listed({
    id: 'zano',
    ticker: 'ZANO',
    name: 'Zano',
    geckoId: 'zano',
    pairs: {},
    plasmaSpark: '#18CFD7',
    feeds: [{ source: 'Zano releases', url: 'https://github.com/hyle-team/zano/releases.atom' }]
  }),
  base: listed({
    id: 'base',
    ticker: 'ETH',
    name: 'Ether on Base',
    geckoId: 'ethereum',
    pairs: { usd: 'ETHUSD', eur: 'ETHEUR', gbp: 'ETHGBP', btc: 'ETHXBT' },
    plasmaSpark: '#2759F6',
    feeds: [{ source: 'Base node releases', url: 'https://github.com/base-org/node/releases.atom' }],
    priceAs: 'eth',
    calibrateAs: 'eth'
  })
}

const base = SIGNAL_ASSETS.base
base.pairLabel = 'ETH-USD'
base.pageTitle = 'Base ETH signals'
base.cardKicker = 'BASE ETH'
base.quoteLabel = quote => `ETH / ${quote}`
base.loading = 'Loading the public ETH market…'
base.heldLabel = 'ETH already held'
base.heldDetail = amount => `${amount} ETH at the last price.`
base.pageDescription = 'An educational reading of the Ether price, which is the gas coin of Base. Not financial advice. This page does not place an order.'
base.nojsDescription = 'Educational Ether-on-Base signal snapshot. Not financial advice. This page does not place an order.'
base.ogTitle = 'Base ETH signals — educational, not advice'
base.nojsTitle = 'Base ETH signals — Leprechaun Swap'
base.nojsLede = 'A server-rendered reading of the public Ether price. Base gas is Ether. No script, no account, no holdings on this page.'

const ZANO_PRIVATE = 'ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap.'
const zano = SIGNAL_ASSETS.zano
zano.logo = '/networks/zano.svg'
zano.swapHref = ZANO_PRIVATE_HREF
zano.swapLabel = 'Private swap'
zano.shareCannot = `This page does not place an order. ${ZANO_PRIVATE}`
zano.pageDescription = `An educational Zano reading from public prices. Not financial advice. This page does not place an order. ${ZANO_PRIVATE}`
zano.nojsDescription = `Educational Zano signal snapshot. Not financial advice. This page does not place an order. ${ZANO_PRIVATE}`
zano.nojsDisclaimer = `Educational only. This is not financial advice, not a recommendation, and not a promise that a price will rise or fall. The snapshot uses the normal risk profile. This page does not place an order. ${ZANO_PRIVATE}`
zano.nojsLede = `A server-rendered reading of the public Zano price. No script, no account, no holdings on this page. ${ZANO_PRIVATE}`

export function signalAsset(id: SignalAssetId = 'xmr'): SignalAsset {
  return SIGNAL_ASSETS[id]
}

/** The coin whose price and candles this page reads. */
export function pricedAsset(id: SignalAssetId): SignalAssetId {
  return SIGNAL_ASSETS[id].priceAs ?? id
}

export function assetAllowsCurrency(id: SignalAssetId, currency: Currency): boolean {
  return signalAsset(id).currencies.includes(currency)
}
