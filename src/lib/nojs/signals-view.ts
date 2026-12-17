import { AppConfig } from '@/config'
import { SIGNAL_ASSET_IDS, type SignalAssetId } from '@/lib/signals/asset'
import { signalAsset } from '@/lib/signals/asset'
import type { BoardRow } from '@/lib/signals/board'
import { formatPercent, formatPrice, formatUtc } from '@/lib/signals/format'
import { currencyLabel, TIMEFRAME, type Currency, type TimeframeId } from '@/lib/signals/profiles'
import { qrSvg } from '@/lib/signals/tip-qr'
import { TIP_ADDRESS, TIP_URI } from '@/lib/signals/tip'
import type { NewsPayload, SignalMarket, SignalReading } from '@/lib/signals/types'
import type { ThreatReport } from '@/lib/signals/threat'
import { documentPage, escapeHtml, themeLinks, type NojsTheme } from '@/lib/nojs/html'
import { signalFeedPaths } from '@/lib/signals/rss'

function spark(values: number[]): string {
  if (values.length < 2) return ''
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const width = 640
  const height = 140
  const d = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width
      const y = height - ((value - min) / span) * height
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Recent close prices" style="width:100%;height:auto"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`
}

function link(asset: SignalAssetId, theme: NojsTheme, currency: Currency, timeframe: TimeframeId): string {
  return `${signalAsset(asset).nojsPath}?theme=${theme}&currency=${currency}&timeframe=${timeframe}`
}

function pickerLabel(id: SignalAssetId): string {
  return id === 'base' ? 'Base' : signalAsset(id).ticker
}

function coinPicker(current: SignalAssetId | 'all', theme: NojsTheme, currency: Currency, timeframe: TimeframeId): string {
  const all = `<a href="/nojs/signals/all?theme=${theme}" ${current === 'all' ? 'aria-current="page"' : ''}>All</a>`
  const coins = SIGNAL_ASSET_IDS.map(id => {
    const allowed = signalAsset(id).currencies.includes(currency) ? currency : 'usd'
    const href = link(id, theme, allowed, timeframe)
    const on = id === current ? ' aria-current="page"' : ''
    return `<a href="${href}"${on}>${escapeHtml(pickerLabel(id))}</a>`
  }).join(' ')
  return `<nav class="themes" aria-label="Signal coin">${all} ${coins}</nav>`
}

export function renderSignalsDocument(input: {
  theme: NojsTheme
  currency: Currency
  timeframe: TimeframeId
  market: SignalMarket | null
  marketError: string | null
  reading: SignalReading | null
  threat: ThreatReport | null
  news: NewsPayload
  asset?: SignalAssetId
}): string {
  const { theme, currency, timeframe } = input
  const asset = signalAsset(input.asset ?? 'xmr')
  const path = `${asset.nojsPath}?currency=${currency}&timeframe=${timeframe}`
  const switches = asset.currencies
    .map(code => `<a href="${link(asset.id, theme, code, timeframe)}" ${code === currency ? 'aria-current="true"' : ''}>${currencyLabel(code)}</a>`)
    .join(' ')
  const frames = (['scalp', 'swing', 'position'] as const)
    .map(id => `<a href="${link(asset.id, theme, currency, id)}" ${id === timeframe ? 'aria-current="true"' : ''}>${TIMEFRAME[id].label}</a>`)
    .join(' ')

  const marketBlock = !input.market
    ? `<div class="alert bad"><strong>No market data.</strong> ${escapeHtml(input.marketError ?? 'The public price sources did not answer.')} Nothing below is a made-up price.</div>`
    : `<p class="amount">${escapeHtml(formatPrice(input.reading?.price ?? input.market.price, currency))}</p>
<p class="fine">${escapeHtml(input.market.source)} · ${escapeHtml(formatUtc(input.market.fetchedAt))}${input.market.stale ? ' · stale' : ''}</p>
<p class="fine">${escapeHtml(input.market.note)}</p>
${spark((input.market.daily ?? []).slice(-90).map(candle => candle.c))}`

  const reading = input.reading
  const scoreBlock = !reading
    ? '<p class="fine">No score. The history was too short, or the price feed was empty.</p>'
    : `<div class="kv">
<div><dt>Call</dt><dd>${escapeHtml(reading.signal)}</dd></div>
<div><dt>Score</dt><dd>${escapeHtml(String(Math.round(reading.score)))} <span class="hint">-100 to +100</span></dd></div>
<div><dt>Regime</dt><dd>${escapeHtml(reading.regime)}</dd></div>
<div><dt>Confidence</dt><dd>${escapeHtml(String(Math.round(reading.confidence)))}%</dd></div>
<div><dt>24h / 7d</dt><dd>${escapeHtml(formatPercent(reading.change24h))} / ${escapeHtml(formatPercent(reading.change7d))}</dd></div>
<div><dt>RSI</dt><dd>${escapeHtml(reading.rsi.toFixed(1))}</dd></div>
</div>
<h2>Why</h2>
${reading.reasons
  .map(
    reason =>
      `<p><strong>${escapeHtml(reason.label)}</strong> <span class="hint">${reason.points > 0 ? '+' : ''}${escapeHtml(reason.points.toFixed(1))}</span><br><span class="fine">${escapeHtml(reason.detail)}</span></p>`
  )
  .join('')}
<h2>Map</h2>
<p class="fine">Volatility distances from the last price. A map, not an order. Spot only.</p>
<div class="kv">
<div><dt>Stop</dt><dd>${escapeHtml(formatPrice(reading.levels.stop, currency))}</dd></div>
<div><dt>Targets</dt><dd>${escapeHtml([reading.levels.tp1, reading.levels.tp2, reading.levels.tp3].map(value => formatPrice(value, currency)).join(' · '))}</dd></div>
<div><dt>Support / resistance</dt><dd>${escapeHtml(formatPrice(reading.levels.support, currency))} / ${escapeHtml(formatPrice(reading.levels.resistance, currency))}</dd></div>
</div>`

  const threat = input.threat
  const threatBlock = !threat
    ? ''
    : `<h2>Threat watch</h2>
<p>${escapeHtml(threat.level)} · ${escapeHtml(String(threat.score))} / 100</p>
<p class="fine">${escapeHtml(asset.nojsTrace)}</p>
${threat.flags.length ? threat.flags.map(flag => `<p><strong>${escapeHtml(flag.label)}</strong><br><span class="fine">${escapeHtml(flag.detail)}</span></p>`).join('') : '<p class="fine">No flags.</p>'}`

  const newsBlock = !asset.feeds.length
    ? ''
    : !input.news.ok
    ? `<h2>News</h2><p class="fine">${escapeHtml(input.news.error ?? 'News feeds did not answer.')}</p>`
    : `<h2>News</h2>
${input.news.stale ? `<p class="fine">${escapeHtml(input.news.error ?? 'Stale headlines.')}</p>` : ''}
${input.news.items
  .map(item => {
    const title = escapeHtml(item.title)
    const meta = escapeHtml(`${item.source}${item.publishedAt ? ` · ${item.publishedAt.slice(0, 10)}` : ''}`)
    const body = item.link
      ? `<a href="${escapeHtml(item.link)}" rel="noreferrer">${title}</a>`
      : `<strong>${title}</strong>`
    return `<p>${body}<br><span class="fine">${meta}</span></p>`
  })
  .join('')}`

  const qr = qrSvg(TIP_URI, 'Monero QR code for the tip address')

  const body = `<header class="top">
<a class="brand" href="${link(asset.id, theme, currency, timeframe)}"><small>Leprechaun Swap</small><strong>${escapeHtml(asset.pageTitle)}</strong></a>
${themeLinks(theme, path)}
</header>
<div class="card">
<div class="alert warn"><strong>Educational only.</strong> ${escapeHtml(asset.nojsDisclaimer.replace(/^Educational only\.\s*/, ''))}</div>
<h1>${escapeHtml(asset.pageTitle)}</h1>
<p class="lede">${escapeHtml(asset.nojsLede)}</p>
${coinPicker(asset.id, theme, currency, timeframe)}
<p class="themes" style="margin-top:12px">${switches}</p>
<p class="themes">${frames}</p>
${marketBlock}
${scoreBlock}
${threatBlock}
${newsBlock}
<h2>Buy me a Blunt</h2>
<p class="fine">Scan the QR code or copy the Monero address below to send an XMR tip. This is not a swap deposit address.</p>
<div class="qr">${qr}</div>
<p class="mono">${escapeHtml(TIP_ADDRESS)}</p>
<p class="fine">QR payload: ${escapeHtml(TIP_URI)}</p>
<p class="fine"><a href="${escapeHtml(asset.pagePath)}">Open the full signals page</a> · <a href="/signals/${asset.id}/feed.xml">RSS</a> · <a href="/signals/${asset.id}/feed.atom">Atom</a>${asset.swapHref ? ` · <a href="${escapeHtml(asset.swapHref)}">${escapeHtml(asset.swapLabel ?? 'Private swap')}</a>` : ''} · <a href="/nojs?theme=${theme}">No-JavaScript swap</a> ${asset.id === 'xmr' ? '(that form does not swap Monero)' : asset.id === 'zano' ? '(Private tab via kyc.rip, not a THORChain swap)' : '(this page does not place an order)'}</p>
</div>`

  const feeds = signalFeedPaths(asset.id)
  return documentPage({
    title: asset.nojsTitle,
    theme,
    body,
    description: asset.nojsDescription,
    canonical: `${AppConfig.baseUrl}${asset.nojsPath}`,
    head: `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(asset.pageTitle)}" href="${AppConfig.baseUrl}${feeds.rss}">
<link rel="alternate" type="application/atom+xml" title="${escapeHtml(asset.pageTitle)}" href="${AppConfig.baseUrl}${feeds.atom}">`
  })
}

export function renderSignalsBoard(input: { theme: NojsTheme; rows: BoardRow[] }): string {
  const { theme } = input
  const body = `<header class="top">
<a class="brand" href="/nojs/signals/all?theme=${theme}"><small>Leprechaun Swap</small><strong>All signals</strong></a>
${themeLinks(theme, '/nojs/signals/all')}
</header>
<div class="card">
<div class="alert warn"><strong>Educational only.</strong> This is not financial advice, not a recommendation, and not a promise that a price will rise or fall. The snapshot uses the normal swing setting in USD. This page does not place an order. Leprechaun Swap cannot swap XMR. ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap.</div>
<h1>All signals</h1>
<p class="lede">A server-rendered reading of each coin on this page. No script, no account, no holdings on this page. ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap.</p>
${coinPicker('all', theme, 'usd', 'swing')}
<table>
<thead><tr><th>Coin</th><th>Call</th><th>Score</th><th>Confidence</th><th>Price</th></tr></thead>
<tbody>
${input.rows
  .map(row => {
    const note = row.hitRate ? '' : '<br><span class="fine">Agreement gauge</span>'
    const err = row.error ? `<br><span class="fine">${escapeHtml(row.error)}</span>` : ''
    return `<tr><td><a href="${escapeHtml(signalAsset(row.id).nojsPath)}?theme=${theme}">${escapeHtml(row.name)}</a>${note}</td><td>${escapeHtml(row.signal)}</td><td>${escapeHtml(row.score)}</td><td>${escapeHtml(row.confidence)}</td><td>${escapeHtml(row.price)}${err}</td></tr>`
  })
  .join('')}
</tbody>
</table>
<p class="fine"><a href="/signals/all">Open the full page</a> · <a href="/signals/feed.xml">RSS</a> · <a href="/signals/feed.atom">Atom</a></p>
</div>`
  return documentPage({
    title: 'All signals — Leprechaun Swap',
    theme,
    body,
    description: 'Educational signal snapshot for every coin on this page. Not financial advice. Leprechaun Swap cannot swap XMR. ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap.',
    canonical: `${AppConfig.baseUrl}/nojs/signals/all`,
    head: `<link rel="alternate" type="application/rss+xml" title="All signals" href="${AppConfig.baseUrl}/signals/feed.xml">
<link rel="alternate" type="application/atom+xml" title="All signals" href="${AppConfig.baseUrl}/signals/feed.atom">`
  })
}
