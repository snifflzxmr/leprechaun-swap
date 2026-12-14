import { AppConfig } from '@/config'
import { TIME_ASSETS } from '@/lib/time-machine/assets'
import { chartLayout } from '@/lib/time-machine/calc'
import { addDays, addMonths, datePresets, formatLongDate, utcToday } from '@/lib/time-machine/dates'
import { DISCLAIMER, LOG_NOTE, formatPct, formatQty, formatUsd, resultQuery, shareText, xShareUrl } from '@/lib/time-machine/format'
import { failureMessage, type LoadedComparison } from '@/lib/time-machine/load'
import { documentPage, escapeHtml, themeLinks, type NojsTheme } from '@/lib/nojs/html'
import type { RawQuery } from '@/lib/time-machine/query'

function options(selected: string): string {
  const known = TIME_ASSETS.some(asset => asset.ticker === selected)
  const extra = !known && selected ? `<option value="${escapeHtml(selected)}" selected>${escapeHtml(selected)}</option>` : ''
  const items = TIME_ASSETS.map(asset => {
    const note = asset.ticker === 'XMR' ? ' — not swappable here' : ''
    const current = asset.ticker === selected ? ' selected' : ''
    return `<option value="${asset.ticker}"${current}>${asset.ticker}${note}</option>`
  }).join('')
  return extra + items
}

function chartSvg(loaded: Extract<LoadedComparison, { ok: true }>): string {
  const layout = chartLayout(loaded.result.points)
  if (!layout) return ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${layout.height}" role="img" aria-label="Hold path and swap path" style="width:100%;height:auto">
<path d="${layout.holdPath}" fill="none" stroke="currentColor" stroke-width="2.25" opacity="0.55"/>
<path d="${layout.swapPath}" fill="none" stroke="var(--gold)" stroke-width="2.75"/>
</svg>
<p class="fine">Muted line: hold ${escapeHtml(loaded.from.ticker)}. Gold line: swap into ${escapeHtml(loaded.to.ticker)}. Breaks are days with no price.</p>`
}

export function renderTimeMachineDocument(input: {
  theme: NojsTheme
  raw: RawQuery | null
  loaded: LoadedComparison | null
  origin: string
  linkOrigin?: string
  notice?: string
}): string {
  const today = utcToday()
  const form = {
    amount: input.raw ? input.raw.amount : '500',
    from: input.raw?.from || 'ETH',
    to: input.raw?.to || 'XMR',
    date: input.raw?.date || addMonths(today, -12)
  }
  const path = '/nojs/time-machine'
  const presets = datePresets(today)
    .map(preset => {
      const query = resultQuery({ amount: form.amount || '500', from: form.from, to: form.to, date: preset.date })
      return `<a href="${path}?${query}&amp;theme=${input.theme}" title="${escapeHtml(preset.hint)}">${escapeHtml(preset.label)}</a>`
    })
    .join(' ')

  const failure = input.notice
    ? `<div class="alert bad" role="alert">${escapeHtml(input.notice)}</div>`
    : input.loaded && !input.loaded.ok
      ? `<div class="alert bad" role="alert">${escapeHtml(failureMessage(input.loaded.failure))}</div>`
      : ''
  let result = ''
  if (input.loaded?.ok) {
    const loaded = input.loaded
    const query = resultQuery({
      amount: String(loaded.result.amountUsd),
      from: loaded.from.ticker,
      to: loaded.to.ticker,
      date: loaded.result.date
    })
    const linkOrigin = input.linkOrigin ?? input.origin
    const pageUrl = `${linkOrigin}/time-machine?${query}`
    const unfurlUrl = `${input.origin}/time-machine?${query}`
    const card = `/time-machine/card?${query}`
    const worth = loaded.result.endDate === loaded.result.today ? 'today' : `on ${formatLongDate(loaded.result.endDate)}`
    const swap = loaded.swapHref
      ? `<p><a class="btn" href="${escapeHtml(loaded.swapHref)}">Try this swap now</a></p><p class="fine">Opens the swap form with this pair. That quote includes fees. This page does not.</p>`
      : loaded.from.ticker === 'XMR' || loaded.to.ticker === 'XMR'
        ? '<p class="fine">Leprechaun Swap cannot swap XMR. This is a price comparison only.</p>'
        : ''
    result = `<h2>Result</h2>
<p>${escapeHtml(loaded.sentence)}</p>
<p class="amount">${escapeHtml(formatPct(loaded.result.differencePct))} <span class="fine">versus holding ${escapeHtml(loaded.from.ticker)}</span></p>
${chartSvg(loaded)}
<div class="kv">
<div><dt>${escapeHtml(loaded.from.ticker)} on ${escapeHtml(formatLongDate(loaded.result.date))}</dt><dd>${escapeHtml(formatUsd(loaded.result.fromPriceThen))}</dd></div>
<div><dt>${escapeHtml(loaded.to.ticker)} on ${escapeHtml(formatLongDate(loaded.result.date))}</dt><dd>${escapeHtml(formatUsd(loaded.result.toPriceThen))}</dd></div>
<div><dt>Held</dt><dd>${escapeHtml(formatQty(loaded.result.fromQty))} ${escapeHtml(loaded.from.ticker)}</dd></div>
<div><dt>Swapped into</dt><dd>${escapeHtml(formatQty(loaded.result.toQty))} ${escapeHtml(loaded.to.ticker)}</dd></div>
<div><dt>Hold value ${escapeHtml(worth)}</dt><dd>${escapeHtml(formatUsd(loaded.result.holdUsd))}</dd></div>
<div><dt>Swap value ${escapeHtml(worth)}</dt><dd>${escapeHtml(formatUsd(loaded.result.swapUsd))}</dd></div>
</div>
<p class="fine">${escapeHtml(loaded.from.ticker)}: ${escapeHtml(loaded.fromSeries.label)}, ${escapeHtml(loaded.fromSeries.firstDate)} through ${escapeHtml(loaded.fromSeries.lastDate)}. ${escapeHtml(loaded.to.ticker)}: ${escapeHtml(loaded.toSeries.label)}, ${escapeHtml(loaded.toSeries.firstDate)} through ${escapeHtml(loaded.toSeries.lastDate)}.</p>
${swap}
<h2>Share card</h2>
<p class="fine">The image shows the amount, the assets, the date, and the two outcomes. No account and no address.</p>
<img src="${escapeHtml(card)}" alt="Share card for this comparison" width="1200" height="630" style="width:100%;height:auto;border-radius:16px;border:1px solid var(--line)">
<p><a class="btn primary" href="${escapeHtml(xShareUrl(shareText(loaded.sentence, loaded.result.differencePct), unfurlUrl))}">Share on X</a></p>
<label>Result link
<input readonly value="${escapeHtml(pageUrl)}">
</label>`
  }

  const body = `<header class="top">
<a class="brand" href="${path}?theme=${input.theme}"><small>Leprechaun Swap</small><strong>Time machine</strong></a>
${themeLinks(input.theme, path)}
</header>
<main class="card">
<div class="alert warn"><strong>Not financial advice.</strong> ${escapeHtml(DISCLAIMER)} Leprechaun Swap cannot swap XMR.</div>
<h1>Swap time machine</h1>
<p class="lede">Server-rendered. No script. Pick a dollar amount, two assets, and a past UTC date.</p>
${failure}
<form method="get" action="${path}">
<input type="hidden" name="theme" value="${input.theme}">
<label>USD amount
<input name="amount" required inputmode="decimal" autocomplete="off" value="${escapeHtml(form.amount)}">
</label>
<div class="row">
<label>From
<select name="from">${options(form.from)}</select>
</label>
<label>To
<select name="to">${options(form.to)}</select>
</label>
</div>
<label>Date (UTC)
<input name="date" type="date" required max="${addDays(today, -1)}" value="${escapeHtml(form.date)}">
</label>
<button class="btn primary" type="submit">Look back</button>
</form>
<p class="themes" style="margin-top:12px">${presets}</p>
${result}
<p class="fine">${escapeHtml(LOG_NOTE)} <a href="/time-machine">Open the full page</a>.</p>
</main>`

  return documentPage({
    title: 'Swap time machine — Leprechaun Swap',
    description: 'Hypothetical past swap versus holding. Fees ignored. Not financial advice. No JavaScript.',
    canonical: `${AppConfig.baseUrl}/time-machine`,
    theme: input.theme,
    noindex: true,
    body
  })
}
