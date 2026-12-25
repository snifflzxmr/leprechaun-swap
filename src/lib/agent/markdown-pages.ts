import { AppConfig } from '@/config'
import { MONERO_FAIL_HOME, MONERO_NODE_NAME, MONERO_NODE_ONION, MONERO_NODE_RPC_PORT, moneroNodeCli, moneroNodeStatusUrl } from '@/lib/monero-node'
import { CORE_MCP } from '@/lib/agent/core-mcp'
import { developerDocBySlug } from '@/lib/agent/developer-docs'
import { developersMarkdown } from '@/lib/agent/developer-portal'
import { homeMarkdown } from '@/lib/agent/discovery-files'
import { faqMarkdown } from '@/lib/faq'
import { guideBySlug, guideMarkdown, guidesIndexMarkdown } from '@/lib/guides'
import { PAIR_PAGES, pairBySlug, pairMarkdown } from '@/lib/pair-pages'
import { warrantCanaryMarkdown } from '@/lib/warrant-canary'
import { aboutMarkdown, contactMarkdown } from '@/lib/agent/trust-pages'
import { deploymentBuild, publicSourceRepo, shortCommit } from '@/lib/deployment'
import { verifyMarkdown } from '@/lib/verify-copy'
import { hasHitRate } from '@/lib/signals/calibration'
import { parseSignalAsset, signalAsset, type SignalAssetId } from '@/lib/signals/asset'

// Markdown twins for HTML pages: appending .md to any content page URL returns
// the markdown representation of that page (/ -> /index.md, /developers ->
// /developers.md, /sell-btc-buy-eth -> /sell-btc-buy-eth.md). Resolved by
// src/proxy.ts after the static discovery-file registry.

const SELL_PREFIX = 'sell-'
const BUY_SEPARATOR = '-buy-'

// Mirrors PAIR_PATTERN in src/app/[pair]/page.tsx: sell-<asset>-buy-<asset>.
function parsePair(slug: string) {
  if (!slug.startsWith(SELL_PREFIX)) return null
  const rest = slug.slice(SELL_PREFIX.length)
  const separator = rest.indexOf(BUY_SEPARATOR)
  if (separator <= 0) return null

  const sell = rest.slice(0, separator)
  const buy = rest.slice(separator + BUY_SEPARATOR.length)
  if (!sell || !buy) return null
  return { sell, buy }
}

const moneroMarkdown = `# Monero launch status — Leprechaun Swap

A live reading of public THORNode data for native XMR. There is no launch date. The page does not invent one.

The checklist is the rollout order. Active nodes on v3.22.0 or newer. The economic mimir ENABLEMONOVAULTKEYGEN, which passes at two thirds of active nodes (the smallest vote count where three times the votes is at least twice the active set). Vault keygen and the next churn, from the newest active vault height plus CHURNINTERVAL. XMR scanners (HALTSCANNERXMR) and how many active nodes report an XMR observe height. Then the XMR.XMR pool, its depth, and the inbound address.

The same read lists HALTMONOVAULTKEYGEN, HALTXMRCHAIN, HALTXMRTRADING, and PAUSELPXMR, with the effective value and the active-node votes. Operational gates use OperationalVotesMin. Trading is reported open only when the pool is Available, inbound is not halted, and this site's server switch is on. Until then the page links to the Private tab and does not open a THORChain Monero swap.

XMR is available now on the swap form's Private tab, through third-party exchanges that kyc.rip rates no-KYC and no-logs. That route is not a THORChain Monero swap and it does not mean the pool is open.

- Private swap: ${AppConfig.baseUrl}/sell-XMR-buy-BTC?private=true
- Page: ${AppConfig.baseUrl}/monero
- JSON: ${AppConfig.baseUrl}/api/monero
- No JavaScript: ${AppConfig.baseUrl}/nojs/monero
- Share card: ${AppConfig.baseUrl}/monero/card

No account, no email signup, and no identity check. The reading is cached for about a minute. A failed THORNode read is shown as status unavailable. A section that did not answer is left blank rather than filled with a zero.
`

const nodeMarkdown = `# ${MONERO_NODE_NAME}

A full, unpruned Monero node published as a Tor onion service. Leprechaun Swap does not swap Monero on this node. Native THORChain Monero swaps are not live. XMR on the swap form's Private tab is a separate route through kyc.rip, not this node and not a THORChain pool.

- Restricted RPC: \`${MONERO_NODE_ONION}:${MONERO_NODE_RPC_PORT}\`
- Status page: ${moneroNodeStatusUrl()}
- Node list: ${MONERO_FAIL_HOME}
- Page: ${AppConfig.baseUrl}/node
- No JavaScript: ${AppConfig.baseUrl}/nojs/node
- Launch tracker: ${AppConfig.baseUrl}/monero

In the Monero GUI, open Settings, then Node, then Remote node. Use the address and port ${MONERO_NODE_RPC_PORT}, and a SOCKS5 proxy at 127.0.0.1:9050. Tor Browser uses 127.0.0.1:9150.

\`\`\`
${moneroNodeCli()}
\`\`\`

Feather Wallet can use this remote node. Point it at this address and port, and use its Tor connection or a SOCKS5 proxy at 127.0.0.1:9050.

This is restricted RPC. A remote node cannot spend your funds. Running your own node is best.

Live status is read on the server from monero.fail when that list includes this node. Otherwise the node's onion page has the status. No account and no email.
`

const signalsMarkdown = `# XMR signals — Leprechaun Swap

Educational reading of the public Monero price. Not financial advice, and not a promise that a price will rise or fall.

Leprechaun Swap cannot swap XMR. This page does not place an order.

- Page: ${AppConfig.baseUrl}/signals
- No-JavaScript snapshot: ${AppConfig.baseUrl}/nojs/signals
- Bitcoin signals: ${AppConfig.baseUrl}/signals/btc
- All coins: ${AppConfig.baseUrl}/signals/all
- RSS: ${AppConfig.baseUrl}/signals/xmr/feed.xml
- Atom: ${AppConfig.baseUrl}/signals/xmr/feed.atom
- Combined feed: ${AppConfig.baseUrl}/signals/feed.xml
- Swap time machine: ${AppConfig.baseUrl}/time-machine

The score blends moving averages, momentum, RSI, MACD, volatility, drawdown, support and resistance, and volume. The points are listed. On daily swing and position, confidence is the shrunk hit rate of similar past calls from 2019 through 2024, not a promise about the next move. The scalp setting keeps an agreement gauge because that count was not fit. Risk, timeframe, and the spot planner stay in the browser. The server is asked for the currency.

The threat watch reads headlines and market statistics. It does not trace Monero.

A tip address for the operator is on the HTML page. It is not a swap deposit address.
`

const bitcoinSignalsMarkdown = `# BTC signals — Leprechaun Swap

Educational reading of the public Bitcoin price. Not financial advice, and not a promise that a price will rise or fall.

This page does not place an order.

- Page: ${AppConfig.baseUrl}/signals/btc
- No-JavaScript snapshot: ${AppConfig.baseUrl}/nojs/signals/btc
- Monero signals: ${AppConfig.baseUrl}/signals
- All coins: ${AppConfig.baseUrl}/signals/all
- RSS: ${AppConfig.baseUrl}/signals/btc/feed.xml
- Atom: ${AppConfig.baseUrl}/signals/btc/feed.atom
- Combined feed: ${AppConfig.baseUrl}/signals/feed.xml
- Share card: ${AppConfig.baseUrl}/signals/btc/card
- Swap time machine: ${AppConfig.baseUrl}/time-machine

The score blends moving averages, momentum, RSI, MACD, volatility, drawdown, support and resistance, and volume. The points are listed. On daily swing and position, confidence is the shrunk hit rate of similar past BTC-USD calls from 2019 through 2024, not a promise about the next move. The scalp setting keeps an agreement gauge because that count was not fit. Risk, timeframe, and the spot planner stay in the browser. The server is asked for the currency.

The threat watch reads headlines and market statistics. It does not trace Bitcoin.

A tip address for the operator is on the HTML page. It is a Monero address, not a swap deposit address.
`

const allSignalsMarkdown = `# All signals — Leprechaun Swap

Educational swing readings for the coins on this page. Not financial advice, and not a promise that a price will rise or fall.

Leprechaun Swap cannot swap XMR. This page does not place an order. ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap.

- Page: ${AppConfig.baseUrl}/signals/all
- No-JavaScript snapshot: ${AppConfig.baseUrl}/nojs/signals/all
- Monero signals: ${AppConfig.baseUrl}/signals
- Bitcoin signals: ${AppConfig.baseUrl}/signals/btc
- RSS: ${AppConfig.baseUrl}/signals/feed.xml
- Atom: ${AppConfig.baseUrl}/signals/feed.atom

The table is the normal swing reading in USD. Confidence is the counted 2019–2024 hit rate where that coin has a fit, and an agreement gauge where it does not.
`

function listedSignalMarkdown(id: SignalAssetId): string {
  const asset = signalAsset(id)
  const confidence = hasHitRate(id)
    ? `On daily swing and position, confidence is the shrunk hit rate of similar past ${asset.pairLabel} calls from 2019 through 2024, not a promise about the next move.`
    : 'Confidence on this coin is an agreement gauge. There were not enough past calls in 2019 through 2024 to fit a hit rate.'
  const order =
    id === 'zano'
      ? 'This page does not place an order. ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap. Leprechaun Swap cannot swap XMR.'
      : 'This page does not place an order. Leprechaun Swap cannot swap XMR.'
  const swap = asset.swapHref ? `\n- Private swap: ${AppConfig.baseUrl}${asset.swapHref}` : ''
  return `# ${asset.pageTitle} — Leprechaun Swap

Educational reading of the public ${asset.name} price. Not financial advice, and not a promise that a price will rise or fall.

${order}

- Page: ${AppConfig.baseUrl}${asset.pagePath}${swap}
- No-JavaScript snapshot: ${AppConfig.baseUrl}${asset.nojsPath}
- All coins: ${AppConfig.baseUrl}/signals/all
- Monero signals: ${AppConfig.baseUrl}/signals
- Bitcoin signals: ${AppConfig.baseUrl}/signals/btc
- Share card: ${AppConfig.baseUrl}${asset.cardPath}
- RSS: ${AppConfig.baseUrl}/signals/${id}/feed.xml
- Atom: ${AppConfig.baseUrl}/signals/${id}/feed.atom
- Combined feed: ${AppConfig.baseUrl}/signals/feed.xml

The score blends moving averages, momentum, RSI, MACD, volatility, drawdown, support and resistance, and volume. The points are listed. ${confidence} The scalp setting keeps an agreement gauge because that count was not fit. Risk, timeframe, and the spot planner stay in the browser. The server is asked for the currency.

The threat watch reads headlines and market statistics. It does not trace ${asset.name}.

A tip address for the operator is on the HTML page. It is a Monero address, not a swap deposit address.
`
}

const payMarkdown = `# Monero pay link — Leprechaun Swap

Create a payment request for a mainnet Monero address, share the link, and later check a transaction key. No account. The address, amount, note, and proof stay in the URL fragment after #, so this server does not receive them.

- Page: ${AppConfig.baseUrl}/pay
- No JavaScript: ${AppConfig.baseUrl}/nojs/pay

The recipient enters a standard address (4…) or a subaddress (8…). Integrated addresses are not used. The amount in XMR and a short note are optional. The live XMR/USD price is an estimate only.

The payer opens the link, pays from a Monero wallet, and can attach the transaction id and transaction key. The browser checks that proof with the same math as monero-wallet-cli check_tx_key. The public transaction is fetched through this site. The transaction key is not sent to the server.

A matching proof shows paid or not paid, the amount received, and the confirmations. The payer can share a receipt link. The recipient reopens it and checks the same proof. A proof can also be checked without creating a request.

This page never asks for a seed phrase, a private spend key, or a view key.
`

const paperWalletMarkdown = `# Monero paper wallet — Leprechaun Swap

Generate a real Monero mainnet paper wallet in the browser and mint a printable double-sided Treasury-style bill. The front is the public deposit side. The back is the vault side with the 25-word seed and private keys.

- Page: ${AppConfig.baseUrl}/paper-wallet

Keys are created with the browser CSPRNG and optional local entropy. The page does not send keys, write them to storage, or ask for an account. Disconnect from the internet, or download the offline HTML file, before generating a bill you will fund.

Anyone who sees the vault side can spend the coins. A view-only export shares the address, view key, and restore date without the spend key.
`

const rescueMarkdown = `# Stuck swap rescue — Leprechaun Swap

Paste an inbound transaction hash, or the deposit address, memo, and amount. The page reads the public THORChain record and explains the usual reasons a swap sits still.

- Page: ${AppConfig.baseUrl}/rescue
- No JavaScript: ${AppConfig.baseUrl}/nojs/rescue

It covers a deposit that is not observed yet, confirmations still counting, an amount under the dust threshold or the outbound fee, a missing or unusable memo, a price-limit refund, a refund to the sending address, a halted chain, paused outbound signing, an outbound in the queue or the delay window, a streaming swap still running, a retired vault address, a refund that returned to an exchange, an Ethereum-style router deposit, and an asset with no available pool.

If the record is not enough, the page says so and lists what to check. It does not hold funds, it does not move funds, and it does not charge a fee. It never asks for a seed phrase or a private key. Anyone who asks for those is a scammer.

The lookup is a POST. The hash is not placed in the page address, and this site's code does not write the hash or the address to a log.
`

const timeMachineMarkdown = `# Swap time machine — Leprechaun Swap

Hypothetical comparison of a past swap against holding the original asset. Fees and slippage are ignored. Not financial advice.

Leprechaun Swap cannot swap XMR. A link to the swap form is shown only for pairs the site can open today.

- Page: ${AppConfig.baseUrl}/time-machine
- No-JavaScript version: ${AppConfig.baseUrl}/nojs/time-machine
- Share card: ${AppConfig.baseUrl}/time-machine/card?amount=500&from=ETH&to=XMR&date=2025-12-08

The result is the query string. Nothing about the comparison is written to an application log.

Prices are daily USD prints from public market data, fetched on the server. CoinGecko's public API returns about 365 days and Kraken's public candles about 720 days. Older dates use Bitfinex or Coinbase Exchange public daily closes. A day with no print is left blank.
`

const poolsMarkdown = `# THORChain pool stats — Leprechaun Swap

Depth, 24 hour volume, APR, APY, earnings, saver deposits, and synth supply for the pools public Midgard or THORNode published.

- Page: ${AppConfig.baseUrl}/pools
- No JavaScript: ${AppConfig.baseUrl}/nojs/pools
- JSON: ${AppConfig.baseUrl}/api/v1/pools
- Network status: ${AppConfig.baseUrl}/status
- Add or withdraw liquidity: ${AppConfig.baseUrl}/pool

The page is cached for about a minute. Midgard supplies 24 hour volume, APR, APY, and earnings. When Midgard does not answer, depth, status, savers, and synth supply still come from THORNode, and the missing columns stay blank. Nothing is invented.

ZEC is omitted because this site does not list it. An XMR pool is shown only when THORChain publishes one, and the page says Leprechaun Swap does not swap XMR on THORChain. The Private tab is a separate kyc.rip route.

Chain trading and signing pauses use the same inbound-address and mimir reading as the network panel on /status.

No account, no email, and no API key.
`

const statusMarkdown = `# Track a swap — Leprechaun Swap

Look up a swap by the transaction hash from your wallet or a block explorer.

- Form: ${AppConfig.baseUrl}/status
- A shareable result is ${AppConfig.baseUrl}/status/<hash>
- Add \`?network=maya\` to read the Maya record, or \`?network=private\` for a private order id

The page reports pending, confirming, completed, refunded, or failed, with the amounts, assets, shortened addresses, and block-explorer links the public record exposes. It does not publish a live rate.

Very new transactions can take until the first confirmation to appear. A private order is checked with kyc.rip. The tracking secret from the swap stays on the device and is sent only for that lookup.
`

const swapIndexMarkdown = `# Swap pairs — Leprechaun Swap

Curated pages for pairs the swap form can open with the assets already selected. USDC and USDT on these pages are the Ethereum tokens. Each page includes the form and does not publish a rate, a fee, or a settlement time.

XMR pairs open the Private tab. They are routes through exchanges kyc.rip rates no-KYC and no-logs. See ${AppConfig.baseUrl}/guides. They are not THORChain swaps. Native THORChain Monero swaps are not live. ZANO stays on the Private tab and is not in this list.

${PAIR_PAGES.map(page => `- [${page.title}](${AppConfig.baseUrl}/swap/${page.slug}) — ${page.blurb}`).join('\n')}
`

function swapPairMarkdown(slug: string, pair: { sell: string; buy: string }) {
  const sell = pair.sell.toUpperCase()
  const buy = pair.buy.toUpperCase()
  const fromAsset = sell.includes('.') ? sell : `<CHAIN>.${sell}`
  const toAsset = buy.includes('.') ? buy : `<CHAIN>.${buy}`

  return `# Swap ${sell} to ${buy} — Leprechaun Swap

Markdown view of ${AppConfig.baseUrl}/${slug}, the Leprechaun Swap page for swapping ${sell} to ${buy}.

This page is an interface to a native cross-chain swap: no bridge, no wrapped token, no account. A user either connects their own wallet and signs locally, or sends funds to a deposit address via a memoless ("instant") swap.

## Get A Live Quote

Rates, fees, and slippage are live and cannot be stated here. Fetch a quote from the public MCP server (no API key):

\`\`\`bash
curl -N -sS ${CORE_MCP.endpoint} \\
  -H 'Content-Type: application/json' \\
  -H 'Accept: application/json, text/event-stream' \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "quote_swap",
      "arguments": {
        "from_asset": "${fromAsset}",
        "to_asset": "${toAsset}",
        "amount": 100000000
      }
    }
  }'
\`\`\`

Assets use \`CHAIN.SYMBOL\` notation (\`BTC.BTC\`, \`ETH.ETH\`), and core MCP amount inputs are integers in 1e8 base units. Parse the SSE \`data:\` event as JSON-RPC and read \`result.structuredContent.data\`. Call \`list_pools\` (page with \`limit\` and \`offset\`) to confirm both assets have an \`available\` pool before quoting — not every symbol pair is tradable.

## Costs

Swapping costs protocol-level fees (inbound gas, outbound fee, liquidity fee), itemized in every quote. This interface adds no subscription or usage fee. See ${AppConfig.baseUrl}/pricing.md.

## Safety

- Quotes, memos, and inbound addresses expire — re-fetch before acting.
- Confirm the destination address before sending; transactions are irreversible.
- Never share private keys or seed phrases. No one operating this site will ask for them.

## More

- Swap interface: ${AppConfig.baseUrl}/${slug}
- Agent guidance: ${AppConfig.baseUrl}/AGENTS.md
- Developer resources: ${AppConfig.baseUrl}/developers.md
- Agent index: ${AppConfig.baseUrl}/llms.txt
`
}

function privacyProofMarkdown(): string {
  const build = deploymentBuild()
  const commit = build.commit ? `${shortCommit(build.commit)} (${build.commit})` : 'Not set in this build (VERCEL_GIT_COMMIT_SHA).'
  const built = build.builtAt ?? 'Not set in this build.'
  return `# Proof of privacy — Leprechaun Swap

This page describes what the website handles and which build is deployed. It is a description of the software, not a legal opinion.

${warrantCanaryMarkdown(AppConfig.baseUrl)}
## What this site does not do

- It does not ask you to create an account.
- It does not ask for your name, an identity document, or any other identity check.
- The pages do not load an analytics tag, an advertising pixel, or a session-replay tool.
- This site's own code does not write your IP address, browser, or wallet address to a log or a database.

## What it does handle

- A language cookie remembers the language you picked.
- This browser stores, on this device, the wallet you connected, recent swaps, the theme, whether Stealth is on, a dismissed announcement, and a referral code if you opened a referral link.
- Swap history stays in this browser. You can turn it off or clear it. It is not sent to a server.
- A finished swap can notify this browser. That choice stays on the device. A Telegram or Nostr ping is sent only when the operator has set a key, and the server does not keep the chat, the key, an address, or a transaction id.
- Addresses and amounts you type are sent to the swap services the page uses so a quote can be priced and a swap can be built. The forwarded request does not include your IP address, your browser, the page you were on, or your cookies.
- A rate limit keeps a salted hash of the IP in memory for at most ten minutes, then drops it.
- The site is hosted on Vercel, which can keep ordinary connection logs. How long those logs are kept is set in the hosting project, not in this code.

## This deployment

- Commit: ${commit}
- Built: ${built}
${build.ref ? `- Git ref: ${build.ref}\n` : ''}
A link to the git repository is included on the HTML page only when that repository is confirmed public.
`
}

// Returns the markdown twin for a page path ('/', '/developers', a pair slug),
// or null when the path has no markdown representation.
export async function markdownForPage(pathname: string): Promise<string | null> {
  if (pathname === '/' || pathname === '') return homeMarkdown
  if (pathname === '/developers') return developersMarkdown
  if (pathname === '/about') return aboutMarkdown
  if (pathname === '/contact') return contactMarkdown
  if (pathname === '/faq') return faqMarkdown
  if (pathname === '/status') return statusMarkdown
  if (pathname === '/pools') return poolsMarkdown
  if (pathname === '/rescue') return rescueMarkdown
  if (pathname === '/pay') return payMarkdown
  if (pathname === '/paper-wallet') return paperWalletMarkdown
  if (pathname === '/bazaar') {
    return `# Leprechaun Bazaar

A non-custodial Monero marketplace on Leprechaun Swap. Sellers list goods and services priced in XMR. Buyers pay the seller's address. Payment proofs are checked against the Leprechaun Monero Node.

- Page: ${AppConfig.baseUrl}/bazaar
- Need XMR: ${AppConfig.baseUrl}/
`
  }
  if (pathname === '/monero') return moneroMarkdown
  if (pathname === '/node') return nodeMarkdown
  if (pathname === '/signals') return signalsMarkdown
  if (pathname === '/signals/btc') return bitcoinSignalsMarkdown
  if (pathname === '/signals/all') return allSignalsMarkdown
  if (pathname.startsWith('/signals/')) {
    const id = parseSignalAsset(pathname.slice('/signals/'.length))
    if (id && id !== 'xmr' && id !== 'btc') return listedSignalMarkdown(id)
  }
  if (pathname === '/time-machine') return timeMachineMarkdown
  if (pathname === '/privacy-proof') return privacyProofMarkdown()
  if (pathname === '/verify') {
    const build = deploymentBuild()
    return verifyMarkdown({ commit: build.commit, sourceDate: build.builtAt, sourceUrl: await publicSourceRepo() })
  }
  if (pathname === '/guides') return guidesIndexMarkdown()
  if (pathname.startsWith('/guides/')) {
    const page = guideBySlug(pathname.slice('/guides/'.length))
    return page ? guideMarkdown(page) : null
  }
  if (pathname === '/swap') return swapIndexMarkdown
  if (pathname.startsWith('/swap/')) {
    const page = pairBySlug(pathname.slice('/swap/'.length))
    return page ? pairMarkdown(page, AppConfig.baseUrl) : null
  }

  const DEVELOPERS_PREFIX = '/developers/'
  if (pathname.startsWith(DEVELOPERS_PREFIX)) {
    return developerDocBySlug.get(pathname.slice(DEVELOPERS_PREFIX.length))?.markdown ?? null
  }

  const slug = pathname.slice(1)
  if (slug.includes('/')) return null

  const pair = parsePair(slug)
  return pair ? swapPairMarkdown(slug, pair) : null
}

// Resolves a request path ending in .md to its page markdown. /index.md is the
// canonical markdown URL for the site root.
export async function markdownForSuffixPath(pathname: string): Promise<string | null> {
  if (!pathname.endsWith('.md')) return null

  const base = pathname.slice(0, -'.md'.length)
  if (base === '/index') return homeMarkdown
  return markdownForPage(base)
}
