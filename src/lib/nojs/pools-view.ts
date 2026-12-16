import { AppConfig } from '@/config'
import { documentPage, escapeHtml, themeLinks, type NojsTheme } from '@/lib/nojs/html'
import type { PoolBoard } from '@/lib/pools/load'
import { formatRatio, formatRunePrice, formatUsd, poolTotals, sortPoolRows, type PoolSort } from '@/lib/pools/stats'

const COLUMNS: { sort: PoolSort; label: string }[] = [
  { sort: 'asset', label: 'Asset' },
  { sort: 'status', label: 'Status' },
  { sort: 'depth', label: 'Depth' },
  { sort: 'volume', label: '24h volume' },
  { sort: 'apr', label: 'APR' },
  { sort: 'apy', label: 'APY' },
  { sort: 'earnings', label: 'Earnings' }
]

function href(theme: NojsTheme, sort: PoolSort, current: PoolSort, dir: 'asc' | 'desc'): string {
  const next = current === sort && dir === 'desc' ? 'asc' : 'desc'
  return `/nojs/pools?theme=${theme}&sort=${sort}&dir=${next}`
}

export function renderPoolsPage(input: { theme: NojsTheme; board: PoolBoard; sort: PoolSort; dir: 'asc' | 'desc' }): string {
  const { theme, board, sort, dir } = input
  const rows = sortPoolRows(board.rows, sort, dir)
  const totals = poolTotals(rows)
  const paused = board.chains.filter(chain => chain.trading === 'paused' || chain.signing === 'paused')
  const pause = paused.length
    ? `<div class="alert warn"><strong>Chain pause.</strong> ${escapeHtml(paused.map(chain => `${chain.chain} ${chain.trading === 'paused' ? 'trading paused' : 'trading'}, ${chain.signing === 'paused' ? 'signing paused' : 'signing'}`).join('; '))}. <a href="/nojs/rescue?theme=${theme}">Open rescue</a>.</div>`
    : `<p class="fine">${board.pausesKnown ? 'No listed chain is paused for trading or signing.' : 'Chain pause status was not available.'}</p>`
  const xmr = rows.some(row => row.xmr)
    ? '<div class="alert warn"><strong>XMR.</strong> THORChain published an XMR pool, so it is listed here. Leprechaun Swap does not swap XMR on THORChain. <a href="/sell-XMR-buy-BTC?private=true">XMR · Private swaps</a> are a separate route through kyc.rip.</div>'
    : ''
  const bodyRows = rows
    .map(row => {
      const savers = row.saversApr === null && row.saversDepthUsd === null ? '—' : `${formatRatio(row.saversApr)} · ${formatUsd(row.saversDepthUsd)}`
      const synth = `${formatUsd(row.synthSupplyUsd)}${row.synthMintPaused ? ' mint paused' : ''}`
      const note = row.xmr ? '<br><span class="fine">Not a THORChain swap. Private tab via kyc.rip</span>' : ''
      const halted = row.tradingHalted ? '<br><span class="fine">trading halted</span>' : ''
      return `<tr><td>${escapeHtml(row.ticker)}<br><span class="fine">${escapeHtml(row.asset)}</span>${note}</td><td>${escapeHtml(row.status)}${halted}</td><td>${formatUsd(row.depthUsd)}</td><td>${formatUsd(row.volume24hUsd)}</td><td>${formatRatio(row.apr)}</td><td>${formatRatio(row.apy)}</td><td>${formatUsd(row.earningsUsd)}</td><td>${savers}</td><td>${escapeHtml(synth)}</td></tr>`
    })
    .join('')
  const table = board.error
    ? `<p>${escapeHtml(board.error)} Nothing below is a made-up pool.</p>`
    : `<div class="scroll"><table>
<thead><tr>${COLUMNS.map(column => `<th><a href="${href(theme, column.sort, sort, dir)}">${column.label}${sort === column.sort ? (dir === 'asc' ? ' ↑' : ' ↓') : ''}</a></th>`).join('')}<th>Savers</th><th>Synth</th></tr></thead>
<tbody>${bodyRows}</tbody>
</table></div>`
  const body = `<header class="top">
<a class="brand" href="/nojs/pools?theme=${theme}"><small>Leprechaun Swap</small><strong>Pool stats</strong></a>
${themeLinks(theme, '/nojs/pools')}
</header>
<div class="card">
<h1>Pool stats</h1>
<p class="lede">A server-rendered reading of public THORChain pools. No script and no account. This page does not add or withdraw liquidity.</p>
${pause}
${xmr}
<div class="kv">
<div><dt>Total value locked</dt><dd>${formatUsd(totals.tvlUsd)}</dd></div>
<div><dt>24h volume</dt><dd>${formatUsd(totals.volume24hUsd)}</dd></div>
<div><dt>RUNE price</dt><dd>${escapeHtml(formatRunePrice(board.runePriceUsd))}</dd></div>
</div>
${table}
<p class="fine">${escapeHtml(board.note)}</p>
<p class="fine"><a href="/pools">Open the full page</a> · <a href="/pools.md">Markdown</a> · <a href="/nojs/status?theme=${theme}">Network status</a></p>
</div>`
  return documentPage({
    title: 'THORChain pool stats — Leprechaun Swap',
    theme,
    body,
    description,
    canonical: `${AppConfig.baseUrl}/nojs/pools`
  })
}

const description = 'Depth, 24h volume, APR, and status for THORChain pools. No account. This site does not swap XMR on THORChain.'
