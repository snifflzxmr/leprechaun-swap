import { AppConfig } from '@/config'
import { documentPage, escapeHtml, themeLinks, type NojsTheme } from '@/lib/nojs/html'
import type { RescueView } from '@/lib/rescue/types'

function header(theme: NojsTheme): string {
  return `<header class="top">
<a class="brand" href="/nojs/rescue?theme=${theme}"><small>Leprechaun Swap</small><strong>No JavaScript</strong></a>
${themeLinks(theme, '/nojs/rescue')}
</header>`
}

function safeHref(href: string): string | undefined {
  try {
    const url = new URL(href)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    return url.toString()
  } catch {
    return undefined
  }
}

const NOTICES = [
  'Anyone who asks for your seed phrase or private key is a scammer. This page never asks for either. Do not type them here.',
  'This page only reads the public THORChain record. It does not hold funds, it does not move funds, and it does not charge a fee.'
]

function notices(): string {
  return `<aside class="alert warn">${NOTICES.map(line => `<p>${escapeHtml(line)}</p>`).join('')}</aside>`
}

export function renderRescueForm(input: { theme: NojsTheme; error?: string }): string {
  const error = input.error ? `<div class="alert bad" role="alert">${escapeHtml(input.error)}</div>` : ''
  const body = `${header(input.theme)}
<main class="card">
<h1>Stuck swap rescue</h1>
<p class="lede">Paste an inbound transaction hash, or the deposit address and what you sent. The server reads the public THORChain record and names the usual stalls. The hash is posted, so it stays out of the address bar.</p>
${notices()}
${error}
<form method="post" action="/nojs/rescue">
<input type="hidden" name="theme" value="${input.theme}">
<label>Transaction hash
<input name="hash" maxlength="300" autocomplete="off" spellcheck="false" placeholder="64-character hash or explorer link">
</label>
<label>Deposit address you sent to <span class="hint">optional</span>
<textarea class="addr" name="destination" maxlength="200" autocomplete="off" spellcheck="false"></textarea>
</label>
<div class="row">
<label>Asset
<input name="asset" maxlength="120" autocomplete="off" spellcheck="false" placeholder="BTC.BTC">
</label>
<label>Amount
<input name="amount" maxlength="40" inputmode="decimal" autocomplete="off" placeholder="0.00">
</label>
</div>
<label>Memo you used <span class="hint">optional</span>
<textarea class="addr" name="memo" maxlength="300" autocomplete="off" spellcheck="false" placeholder="=:ETH.ETH:0x…"></textarea>
</label>
<label class="check"><input type="checkbox" name="noMemo" value="1"> <span>I sent it with no memo</span></label>
<label class="check"><input type="checkbox" name="sentFromExchange" value="1"> <span>I sent this from an exchange</span></label>
<label class="check"><input type="checkbox" name="evmReverted" value="1"> <span>The explorer shows this transaction failed or reverted</span></label>
<button class="btn primary" type="submit">Diagnose</button>
</form>
<p class="fine">Nothing you type is written to a log by this site. <a href="/nojs/status?theme=${input.theme}">Track a hash</a> shows the stages without this reading.</p>
</main>`
  return documentPage({
    title: 'Stuck swap rescue — Leprechaun Swap',
    description: 'Read a THORChain inbound hash and see why a swap is stuck. No account, no keys, no fee. Server-rendered, no scripts.',
    canonical: `${AppConfig.baseUrl}/rescue`,
    theme: input.theme,
    body
  })
}

export function renderRescueResult(input: { theme: NojsTheme; view: RescueView }): string {
  const view = input.view
  const paragraphs = view.paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('')
  const eta = view.eta ? `<p class="alert warn">${escapeHtml(view.eta)}</p>` : ''
  const steps = view.steps.length ? `<ol>${view.steps.map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ol>` : ''
  const evidence = view.evidence
    .map(link => {
      const href = safeHref(link.href)
      if (!href) return ''
      return `<li><a href="${escapeHtml(href)}">${escapeHtml(link.label)}</a></li>`
    })
    .join('')
  const links = evidence ? `<ul>${evidence}</ul>` : ''
  const template = view.template
    ? `<h2>Message for the exchange</h2><p><strong>${escapeHtml(view.template.subject)}</strong></p><textarea class="addr" readonly>${escapeHtml(view.template.body)}</textarea>`
    : ''
  const checks = view.checks.length ? `<h2>What to check</h2><ul>${view.checks.map(check => `<li>${escapeHtml(check)}</li>`).join('')}</ul>` : ''
  const body = `${header(input.theme)}
<main class="card">
<h1>${escapeHtml(view.title)}</h1>
${notices()}
${paragraphs}
${eta}
${steps}
${links}
${template}
${checks}
<p><a class="btn" href="/nojs/rescue?theme=${input.theme}">Look up another</a></p>
</main>`
  return documentPage({
    title: `${view.title} — Leprechaun Swap`,
    theme: input.theme,
    body,
    noindex: true
  })
}
