import { AppConfig } from '@/config'
import { moneroNodeLogo } from '@/lib/monero-node-logo'
import {
  MONERO_FAIL_HOME,
  MONERO_NODE_LOGO_ALT,
  MONERO_NODE_NAME,
  MONERO_NODE_RPC_PORT,
  formatCheckedAt,
  formatNodeHeight,
  moneroNodeCli,
  moneroNodeRpcAddress,
  moneroNodeStatusUrl,
  type MoneroNodeStatus
} from '@/lib/monero-node'
import { documentPage, escapeHtml, themeLinks, type NojsTheme } from '@/lib/nojs/html'

const description =
  'A full, unpruned Monero node over Tor, with restricted RPC on port 18089. Leprechaun Swap does not swap Monero on this node.'

export function renderNodeDocument(input: { theme: NojsTheme; status: MoneroNodeStatus | null; notice?: string }): string {
  const { theme, status } = input
  const rpc = moneroNodeRpcAddress()
  const cli = moneroNodeCli()
  const statusUrl = moneroNodeStatusUrl()
  const notice = input.notice ? `<div class="alert warn" role="alert">${escapeHtml(input.notice)}</div>` : ''
  const reading = status
    ? `<div class="kv" role="status">
<div><dt>Status</dt><dd>${status.online ? 'Online' : 'Offline'}</dd></div>
<div><dt>Height</dt><dd>${escapeHtml(formatNodeHeight(status.height))}</dd></div>
<div><dt>Last checked</dt><dd>${escapeHtml(formatCheckedAt(status.checkedAt))}</dd></div>
</div>`
    : `<p class="lede" role="status">Status unavailable. The node's own status page shows whether it is up.</p>`

  const logo = moneroNodeLogo()
  const heading = logo
    ? `<div class="node-head"><picture><source srcset="${escapeHtml(logo.webp)}" type="image/webp"><img src="${escapeHtml(logo.png)}" alt="${escapeHtml(MONERO_NODE_LOGO_ALT)}" width="512" height="512"></picture><div><p class="fine">Full, unpruned node · Tor</p><h1>${escapeHtml(MONERO_NODE_NAME)}</h1></div></div>`
    : `<p class="fine">Full, unpruned node · Tor</p><h1>${escapeHtml(MONERO_NODE_NAME)}</h1>`
  const body = `<header class="top">
<a class="brand" href="/nojs/node?theme=${theme}"><small>Leprechaun Swap</small><strong>${escapeHtml(MONERO_NODE_NAME)}</strong></a>
${themeLinks(theme, '/nojs/node')}
</header>
<main class="card">
${heading}
<p class="lede">A full, unpruned Monero node, published as a Tor onion service. Leprechaun Swap does not swap Monero on this node.</p>
${notice}
<p class="fine">Restricted RPC · port ${MONERO_NODE_RPC_PORT}</p>
<p class="mono">${escapeHtml(rpc)}</p>
<p class="fine">Select the address to copy it. This page runs no scripts.</p>
${reading}
<p class="fine">This reading comes from the public monero.fail list when the node is on it, checked on the server about every five minutes.</p>
<h2>Connect</h2>
<h3>Monero GUI</h3>
<p>Open Settings, then Node, then Remote node. Use this address and port ${MONERO_NODE_RPC_PORT}, and a SOCKS5 proxy at 127.0.0.1:9050. Tor Browser uses 127.0.0.1:9150.</p>
<h3>Monero CLI</h3>
<code class="block">${escapeHtml(cli)}</code>
<h3>Feather Wallet</h3>
<p>Feather Wallet can use this remote node. Point it at this address and port, and use its Tor connection or a SOCKS5 proxy at 127.0.0.1:9050.</p>
<p>This is restricted RPC. A remote node cannot spend your funds. Running your own node is best.</p>
<p class="xmr-actions">
<a class="btn" href="${escapeHtml(statusUrl)}" rel="noopener noreferrer">Node status page</a>
<a class="btn" href="${escapeHtml(MONERO_FAIL_HOME)}" rel="noopener noreferrer">monero.fail</a>
</p>
<p class="fine">A normal browser cannot open the onion status page. Use Tor Browser.</p>
<p class="fine">Native THORChain Monero swaps are not live. <a href="/monero">The launch tracker</a> only reports the public steps toward them. <a href="/sell-XMR-buy-BTC?private=true">XMR · Private swaps</a> are available through exchanges kyc.rip rates no-KYC and no-logs. That is not a THORChain swap.</p>
<p class="fine"><a href="/node">Open the main node page</a> · <a href="/node.md">Markdown</a> · <a href="/nojs/monero?theme=${theme}">Monero launch status</a></p>
<p class="fine">Monero and the Monero logo are trademarks of The Monero Project. Leprechaun Swap is not affiliated with The Monero Project.</p>
</main>`

  return documentPage({
    title: `${MONERO_NODE_NAME} — Leprechaun Swap`,
    description,
    canonical: `${AppConfig.baseUrl}/nojs/node`,
    image: logo ? `${AppConfig.baseUrl}${logo.png}` : undefined,
    theme,
    body,
    refreshSeconds: 300,
    footerNote: 'No account. No email. This page does not ask who you are.'
  })
}
