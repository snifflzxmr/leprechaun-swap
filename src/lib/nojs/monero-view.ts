import { AppConfig } from '@/config'
import { documentPage, escapeHtml, themeLinks, type NojsTheme } from '@/lib/nojs/html'
import { stageStateLabel, type LaunchReport, type StageMeter } from '@/lib/monero-launch'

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
  const meter = (item: StageMeter | null) => {
    if (!item || item.max <= 0) return ''
    const percent = Math.max(0, Math.min(100, Math.round((item.value / item.max) * 100)))
    const max = Math.max(item.max, item.value)
    return `<div class="meter" role="meter" aria-valuemin="0" aria-valuenow="${item.value}" aria-valuemax="${max}" aria-label="${escapeHtml(item.label)}"><span style="width:${percent}%"></span></div><p class="fine">${escapeHtml(item.label)}</p>`
  }
  const steps = report.stages
    .map(stage => {
      const word = stageStateLabel(stage.state)
      return `<li class="${CLASS[stage.state]}"><span class="mark" aria-hidden="true"></span><span><span class="pill">${escapeHtml(word)}</span> ${escapeHtml(stage.title)}<br><span class="hint">${escapeHtml(stage.detail)}</span>${meter(stage.meter)}</span></li>`
    })
    .join('')
  const gates = report.gates
    .map(gate => {
      const votes = gate.votesKnown
        ? gate.votes.length
          ? gate.votes.map(bucket => `${bucket.count} voting ${bucket.value}`).join(', ')
          : 'No active node has voted.'
        : 'Votes not checked.'
      const required = gate.required != null ? ` ${gate.required} required.` : ''
      const effective = gate.effectiveKnown ? `Effective ${gate.effective == null ? 'not set' : gate.effective}.` : 'Effective value not checked.'
      return `<li><strong>${escapeHtml(gate.key)}</strong> · ${escapeHtml(gate.statusLabel)}<br><span class="hint">${escapeHtml(gate.explanation)}</span><br><span class="hint">${escapeHtml(effective)} ${escapeHtml(votes)}${escapeHtml(required)}</span>${meter(gate.meter)}</li>`
    })
    .join('')
  const gateBlock = gates ? `<h2>Mimir gates</h2><ul class="gates">${gates}</ul>` : ''
  const voterItems = (report.voters ?? [])
    .map(
      voter =>
        `<li><span class="mono">${escapeHtml(voter.address)}</span><span>${escapeHtml(voter.version ?? '—')}</span><span>${escapeHtml(voter.bondRune ? `${voter.bondRune} RUNE` : '—')}</span></li>`
    )
    .join('')
  const voterBlock = voterItems
    ? `<details class="voters"><summary>${report.voters?.length ?? 0} nodes voted to enable XMR keygen</summary><ul>${voterItems}</ul></details>`
    : ''
  const missing =
    report.ok && report.missing.length ? `<p class="fine">Not checked: ${escapeHtml(report.missing.join(', '))}</p>` : ''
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
${missing}
${gateBlock}
${voterBlock}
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
