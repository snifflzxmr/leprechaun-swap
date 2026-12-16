import { AppConfig } from '@/config'
import { documentPage, escapeHtml, themeLinks, type NojsTheme } from '@/lib/nojs/html'
import { stageStateLabel, type LaunchReport } from '@/lib/monero-launch'

const CLASS: Record<LaunchReport['stages'][number]['state'], string> = {
  done: 'done',
  current: 'now',
  waiting: 'waiting',
  unknown: 'unknown'
}

export function renderMoneroDocument(input: {
  theme: NojsTheme
  report: LaunchReport
  shareUrl: string
  intentUrl: string
  cardUrl: string
  notice?: string
}): string {
  const { theme, report } = input
  const lede = input.notice ?? report.lede
  const steps = report.stages
    .map(stage => {
      const word = stageStateLabel(stage.state)
      return `<li class="${CLASS[stage.state]}"><span class="mark" aria-hidden="true"></span><span><span class="pill">${escapeHtml(word)}</span> ${escapeHtml(stage.title)}<br><span class="hint">${escapeHtml(stage.detail)}</span></span></li>`
    })
    .join('')
  const ctas = report.ctas
    .map((cta, index) => `<a class="btn${index === 0 ? ' primary' : ''}" href="${escapeHtml(cta.href)}">${escapeHtml(cta.label)}</a>`)
    .join(' ')
  const ctaBlock = ctas
    ? `<p class="xmr-actions">${ctas}</p><p class="fine">The no-JavaScript quote form does not swap Monero. These links open the main swap.</p>`
    : ''
  const offer = report.privateOffer
  const privateBlock = offer
    ? `<p class="xmr-actions"><a class="btn primary" href="${escapeHtml(offer.href)}">${escapeHtml(offer.label)}</a></p><p class="fine">${escapeHtml(offer.note)} The no-JavaScript quote form does not open this route.</p>`
    : ''
  const body = `<header class="top">
<a class="brand" href="/nojs/monero?theme=${theme}"><small>Leprechaun Swap</small><strong>Monero status</strong></a>
${themeLinks(theme, '/nojs/monero')}
</header>
<main class="card">
<p class="fine">${escapeHtml(report.eyebrow)}${report.badge ? ` · ${escapeHtml(report.badge)}` : ''}</p>
<h1>${escapeHtml(report.headline)}</h1>
<p class="lede" role="status">${escapeHtml(lede)}</p>
<div class="kv">
<div><dt>Since the code shipped</dt><dd>${escapeHtml(report.daysLabel)}</dd></div>
<div><dt>Note</dt><dd>${escapeHtml(report.daysNote)}</dd></div>
<div><dt>THORNode</dt><dd>${escapeHtml(report.checkedLabel)}</dd></div>
<div><dt>Code</dt><dd>${escapeHtml(report.shippedLabel)}</dd></div>
</div>
<ol class="stages">${steps}</ol>
${privateBlock}
${ctaBlock}
<p><a href="${escapeHtml(input.intentUrl)}" rel="noreferrer">Share on X</a></p>
<p class="fine anywhere"><a href="${escapeHtml(input.shareUrl)}">${escapeHtml(input.shareUrl)}</a></p>
<p class="fine">No account. No email. No identity check. <a href="/monero">Open the main status page</a> · <a href="/monero.md">Markdown</a></p>
<p class="fine">Monero and the Monero logo are trademarks of The Monero Project. Leprechaun Swap is not affiliated with The Monero Project.</p>
</main>`
  return documentPage({
    title: `${report.headline} — Leprechaun Swap`,
    description: lede,
    canonical: `${AppConfig.baseUrl}/nojs/monero`,
    image: input.cardUrl,
    theme,
    body,
    refreshSeconds: 60,
    footerNote: 'No account. No email. This page does not ask who you are.'
  })
}
