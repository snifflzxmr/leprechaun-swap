import type { NojsAsset } from '@/lib/nojs/assets'
import {
  DESTINATION_MISMATCH,
  EXPIRED_BODY,
  EXPIRED_TITLE,
  EXPIRES_IN,
  FEES_INCLUDED,
  HIGH_IMPACT,
  LOSS_OF_FUNDS,
  LTC_MWEB,
  MEMO_REQUIRED,
  REFUND_MISMATCH,
  SEND_EXACT,
  TAPROOT
} from '@/lib/nojs/copy'
import { documentPage, escapeHtml, themeLinks, type NojsTheme } from '@/lib/nojs/html'
import { AppConfig } from '@/config'
import type { NojsQuoteView } from '@/lib/nojs/quote'
import type { StageRow } from '@/lib/nojs/progress'
import type { StatusLookup } from '@/lib/swap-status'
import { isHaltedQuoteMessage, quoteFailureMessage } from '@/lib/halted-quote'

export function quoteErrorText(error: string): string {
  if (error === 'destination') return DESTINATION_MISMATCH
  if (error === 'refund') return REFUND_MISMATCH
  if (error === 'taproot') return TAPROOT
  if (isHaltedQuoteMessage(error)) return quoteFailureMessage({ error })
  return error
}

function header(theme: NojsTheme, path: string): string {
  return `<header class="top">
<a class="brand" href="/nojs?theme=${theme}"><small>Leprechaun Swap</small><strong>No JavaScript</strong></a>
${themeLinks(theme, path)}
</header>`
}

function formatSeconds(total: number): string {
  const seconds = Math.max(0, Math.round(total))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60
  const parts: string[] = []
  if (hours) parts.push(`${hours} hour${hours === 1 ? '' : 's'}`)
  if (minutes) parts.push(`${minutes} minute${minutes === 1 ? '' : 's'}`)
  if (!hours && rest) parts.push(`${rest} second${rest === 1 ? '' : 's'}`)
  return parts.join(' ') || 'under a minute'
}

function formatUtc(unix: number): string {
  const date = new Date(unix * 1000)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`
}

export function renderForm(input: { theme: NojsTheme; assets: NojsAsset[]; error?: string; values?: Record<string, string> }): string {
  const values = input.values ?? {}
  const groups = new Map<string, NojsAsset[]>()
  for (const asset of input.assets) {
    const list = groups.get(asset.chainLabel) ?? []
    list.push(asset)
    groups.set(asset.chainLabel, list)
  }
  const options = (selected: string | undefined, fallback: string) =>
    [...groups.entries()]
      .map(([label, assets]) => {
        const items = assets
          .map(asset => {
            const current = selected ? asset.id.toUpperCase() === selected.toUpperCase() : asset.id === fallback
            return `<option value="${escapeHtml(asset.id)}"${current ? ' selected' : ''}>${escapeHtml(asset.ticker)}</option>`
          })
          .join('')
        return `<optgroup label="${escapeHtml(label)}">${items}</optgroup>`
      })
      .join('')

  const error = input.error ? `<div class="alert bad" role="alert">${escapeHtml(input.error)}</div>` : ''
  const body = `${header(input.theme, '/nojs')}
<main class="card">
<h1>Swap without JavaScript</h1>
<p class="lede">Send from your own wallet. This page asks THORChain or Maya for a quote, then shows the deposit address and the memo. It does not connect a wallet, and it does not offer Monero. Monero on the main site is the Private tab, through exchanges kyc.rip rates no-KYC and no-logs, not this form and not THORChain.</p>
${error}
<form method="post" action="/nojs/quote">
<input type="hidden" name="theme" value="${input.theme}">
<div class="row">
<label>From
<select name="from" required>${options(values.from, 'BTC.BTC')}</select>
</label>
<label>To
<select name="to" required>${options(values.to, 'ETH.ETH')}</select>
</label>
</div>
<label>Amount
<input name="amount" required inputmode="decimal" autocomplete="off" maxlength="40" placeholder="0.00" value="${escapeHtml(values.amount ?? '')}">
</label>
<label>Destination address
<textarea class="addr" name="destination" required autocomplete="off" spellcheck="false" maxlength="256" placeholder="Address that receives the swap">${escapeHtml(values.destination ?? '')}</textarea>
<span class="hint">The chain of the asset you receive. A THORName is not looked up here — paste the address.</span>
</label>
<label>Refund address <span class="hint">optional</span>
<textarea class="addr" name="refund" autocomplete="off" spellcheck="false" maxlength="256" placeholder="Address on the chain you send from">${escapeHtml(values.refund ?? '')}</textarea>
</label>
<button class="btn primary" type="submit">Get quote</button>
</form>
<p class="fine">The same fields are accepted as a GET query on <a href="/nojs/quote">/nojs/quote</a>. The form uses POST so the addresses stay out of the address bar. A stuck swap can be read at <a href="/nojs/rescue?theme=${input.theme}">/nojs/rescue</a>.</p>
</main>`
  return documentPage({
    title: 'No-JavaScript swap — Leprechaun Swap',
    description: 'Swap native assets with JavaScript off. The quote, deposit address, memo, and QR code are server-rendered. No scripts. No cookies. No account.',
    canonical: `${AppConfig.baseUrl}/nojs`,
    theme: input.theme,
    body
  })
}

function ack(id: string, text: string): string {
  return `<label class="check"><input id="${id}" type="checkbox"> <span>${escapeHtml(text)} <strong>${escapeHtml(LOSS_OF_FUNDS)}</strong></span></label>`
}

export function renderQuote(input: { theme: NojsTheme; quote?: NojsQuoteView; error?: string; qr?: string; now?: number }): string {
  const theme = input.theme
  if (!input.quote) {
    const body = `${header(theme, '/nojs')}
<main class="card">
<h1>Quote</h1>
<div class="alert bad" role="alert">${escapeHtml(quoteErrorText(input.error || 'The quote service did not return a route.'))}</div>
<p><a class="btn" href="/nojs?theme=${theme}">Back to the form</a></p>
</main>`
    return documentPage({ title: 'Quote — Leprechaun Swap', theme, body, noindex: true })
  }

  const quote = input.quote
  const now = input.now ?? Date.now()
  const expired = quote.expiresAt != null && quote.expiresAt * 1000 <= now
  const remaining = quote.expiresAt != null ? Math.max(0, quote.expiresAt - Math.floor(now / 1000)) : undefined
  const fees = quote.fees.length
    ? `<div class="kv">${quote.fees
        .map(
          fee =>
            `<div><dt>${escapeHtml(fee.label)}</dt><dd>${escapeHtml(fee.amount)} ${escapeHtml(fee.ticker)}</dd></div>`
        )
        .join('')}</div><p class="fine">${escapeHtml(FEES_INCLUDED)}</p>`
    : ''
  const impact = quote.priceImpact ? `<div><dt>Slippage</dt><dd>${escapeHtml(quote.priceImpact)} price impact · ${escapeHtml(quote.tolerancePercent)}% tolerance</dd></div>` : `<div><dt>Slippage tolerance</dt><dd>${escapeHtml(quote.tolerancePercent)}%</dd></div>`
  const minimum = quote.minimumAmount ? `<div><dt>Minimum received</dt><dd>${escapeHtml(quote.minimumAmount)} ${escapeHtml(quote.buy.ticker)}</dd></div>` : ''
  const eta = quote.estimatedSeconds ? `<div><dt>Estimated time</dt><dd>${escapeHtml(formatSeconds(quote.estimatedSeconds))}</dd></div>` : ''
  const dust = quote.dust ? `<p class="fine">Do not send below the dust threshold of ${escapeHtml(quote.dust)} ${escapeHtml(quote.sell.ticker)}.</p>` : ''
  const expiryLine =
    quote.expiresAt == null
      ? ''
      : `<p><strong>${escapeHtml(EXPIRES_IN)}</strong> ${escapeHtml(remaining != null ? formatSeconds(remaining) : '')} <span class="hint">(${escapeHtml(formatUtc(quote.expiresAt))})</span></p>`

  const expiredBlock = `<div class="alert bad" role="status"><p><strong>${escapeHtml(EXPIRED_TITLE)}</strong></p><p>${escapeHtml(EXPIRED_BODY)}</p></div>`
  const gates = [
    ack('ack-exact', SEND_EXACT),
    quote.involvesLtc ? ack('ack-ltc', LTC_MWEB) : '',
    quote.highImpact ? `<label class="check"><input id="ack-impact" type="checkbox"> <span>${escapeHtml(HIGH_IMPACT)}</span></label>` : ''
  ].join('')
  const qr = input.qr ? `<div class="qr" role="img" aria-label="QR code of the deposit address">${input.qr}</div>` : ''
  const notes = quote.notes ? `<div class="alert warn"><p>${escapeHtml(quote.notes)}</p></div>` : ''
  const deposit = expired
    ? expiredBlock
    : `${gates}
<div class="deposit">
<p class="amount">${escapeHtml(quote.sellAmount)} ${escapeHtml(quote.sell.ticker)}</p>
<p class="hint">Send exactly that amount from a self-custody wallet. <span class="pill">${escapeHtml(quote.sell.chainLabel)}</span></p>
<p><strong>Deposit address</strong></p>
<code class="block gated">${escapeHtml(quote.inboundAddress)}</code>
<p><strong>${escapeHtml(MEMO_REQUIRED)}</strong></p>
<code class="block gated">${escapeHtml(quote.memo)}</code>
<p class="fine">The QR code is the deposit address. It does not include the memo. Sending without the memo will result in ${escapeHtml(LOSS_OF_FUNDS)}</p>
<div class="gated">${qr}</div>
${expiryLine}
${notes}
${dust}
</div>`

  const body = `${header(theme, `/nojs?theme=${theme}`)}
<main class="card">
<h1>You receive about ${escapeHtml(quote.expectedAmount)} ${escapeHtml(quote.buy.ticker)}</h1>
<p class="lede">${escapeHtml(quote.providerLabel)}. Check the memo and the expiry before you send.</p>
<div class="kv">
<div><dt>Expected output</dt><dd>${escapeHtml(quote.expectedAmount)} ${escapeHtml(quote.buy.ticker)}</dd></div>
${minimum}
${impact}
${eta}
</div>
${fees}
${deposit}
<p><a class="btn" href="/nojs?theme=${theme}">New quote</a></p>
<p class="fine">After the transaction is sent, <a href="/nojs/status?theme=${theme}">track it by its hash</a>. This page does not refresh the quote — a new visit asks for a new deposit address.</p>
</main>`
  return documentPage({ title: 'Quote — Leprechaun Swap', theme, body, noindex: true })
}

const STATE_LABEL: Record<string, string> = {
  pending: 'Pending',
  awaiting: 'Waiting for deposit',
  confirming: 'Confirming',
  completed: 'Completed',
  refunded: 'Refunded',
  failed: 'Failed'
}

const DETAIL: Record<string, string> = {
  pending: 'The swap is in progress.',
  awaiting: 'Waiting for your deposit. Nothing has been received.',
  confirming: 'The inbound transaction has been seen and is waiting for confirmations.',
  outbound: 'The swap is done on the way in. The outbound has not been sent yet.',
  completed: 'The swap finished and the outbound is recorded.',
  refunded: 'The swap was refunded.',
  refunding: 'A refund is in progress.',
  failed: 'The swap did not complete.'
}

function stageList(stages: StageRow[]): string {
  if (!stages.length) return ''
  const items = stages
    .map(stage => {
      const detail = stage.detail ? ` <span class="hint">${escapeHtml(stage.detail)}</span>` : ''
      return `<li class="${stage.state}"><span class="mark" aria-hidden="true"></span><span>${escapeHtml(stage.label)}${detail}</span></li>`
    })
    .join('')
  return `<ol class="stages">${items}</ol>`
}

export function renderStatus(input: {
  theme: NojsTheme
  hash?: string
  secret?: string
  lookup?: StatusLookup
  stages?: StageRow[]
  refresh: boolean
}): string {
  const theme = input.theme
  const value = input.hash ?? ''
  const secret = input.secret ?? ''
  let result = '<p class="lede">Paste the transaction hash from your wallet or a block explorer.</p>'
  if (input.lookup?.kind === 'invalid') {
    result = `<div class="alert bad" role="status"><h2>That does not look like a transaction hash</h2><p>Paste the 64-character hash from the wallet or the block explorer. A full explorer link is fine.</p></div>`
  } else if (input.lookup?.kind === 'unavailable') {
    result = `<div class="alert bad" role="status"><h2>Status could not be loaded</h2><p>The status service did not answer. This page tries again on its own.</p></div>`
  } else if (input.lookup?.kind === 'not_found') {
    result = `<div class="alert warn" role="status"><h2>No swap found</h2><p>Nothing indexed matches this hash yet. A transaction that was just sent can take until the first confirmation to show up.</p></div>`
  } else if (input.lookup?.kind === 'found') {
    const swap = input.lookup.swap
    const sent = swap.sent.amount ? `${swap.sent.amount} ${swap.sent.ticker}` : swap.sent.ticker
    const received = swap.received.amount ? `${swap.received.amount} ${swap.received.ticker}` : swap.received.ticker
    const via = swap.via === 'maya' ? '<p class="fine">Record from Maya</p>' : swap.via === 'private' ? '<p class="fine">Private order, via kyc.rip</p>' : ''
    const stateLabel = swap.detail === 'awaiting' ? STATE_LABEL.awaiting : STATE_LABEL[swap.status] || swap.status
    result = `<p><span class="pill">${escapeHtml(stateLabel)}</span></p>
<p>${escapeHtml(DETAIL[swap.detail] || '')}</p>
${via}
<div class="kv">
<div><dt>Sent</dt><dd>${escapeHtml(sent)}</dd></div>
<div><dt>Received</dt><dd>${escapeHtml(received)}${swap.received.estimated ? ' <span class="hint">expected, not yet sent</span>' : ''}</dd></div>
</div>
${stageList(input.stages ?? [])}`
  }

  const refreshNote = input.refresh ? '<p class="fine">This page refreshes every 20 seconds.</p>' : ''
  const statusPath = input.hash
    ? `/nojs/status?hash=${encodeURIComponent(input.hash)}${secret ? `&secret=${encodeURIComponent(secret)}` : ''}`
    : '/nojs/status'
  const body = `${header(theme, statusPath)}
<main class="card">
<h1>Track a swap</h1>
<form method="get" action="/nojs/status">
<input type="hidden" name="theme" value="${theme}">
<label>Transaction hash or private order id
<input name="hash" required maxlength="300" autocomplete="off" spellcheck="false" value="${escapeHtml(value)}" placeholder="64-character transaction hash or order id">
</label>
<label>Tracking secret, for a private order
<input name="secret" maxlength="200" autocomplete="off" spellcheck="false" value="${escapeHtml(secret)}" placeholder="Only if you have one">
</label>
<button class="btn primary" type="submit">Check status</button>
</form>
${result}
${refreshNote}
${
  value
    ? `<form method="post" action="/nojs/rescue">
<input type="hidden" name="theme" value="${theme}">
<input type="hidden" name="hash" value="${escapeHtml(value)}">
<button class="btn" type="submit">Diagnose this hash</button>
</form>`
    : `<p class="fine"><a href="/nojs/rescue?theme=${theme}">Diagnose a stuck swap</a></p>`
}
<p class="fine">A transaction hash is read from Midgard and THORNode. A private order id is read from kyc.rip. Paste the tracking secret with it when you have one.</p>
</main>`
  return documentPage({
    title: 'Track a swap — Leprechaun Swap',
    theme,
    body,
    refreshSeconds: input.refresh ? 20 : undefined,
    noindex: !!input.hash
  })
}
