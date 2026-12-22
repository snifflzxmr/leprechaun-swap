import { AppConfig } from '@/config'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { MONERO_NODE_NAME } from '@/lib/monero-node'
import { cachedObservatoryGrade, securityScanBadges } from '@/lib/security-scans'

export type NojsTheme = 'forest' | 'plasma'

export function parseTheme(value: string | undefined): NojsTheme {
  return value === 'plasma' ? 'plasma' : 'forest'
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const CSS = `
:root, html.dark {
  color-scheme: dark;
  --bg: #06110d;
  --bg-2: #0a1a14;
  --card: #10261d;
  --inset: #0c1f18;
  --ink: #f4fbf6;
  --muted: #9fbfb0;
  --gold: #f0c85a;
  --line: rgba(240, 200, 90, 0.32);
  --accent: #1fbf78;
  --accent-ink: #042116;
  --danger: #ffb4ae;
  --danger-bg: rgba(255, 120, 100, 0.12);
  --warn-bg: rgba(240, 200, 90, 0.12);
  --ok: #8dface;
  --shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
}
html.plasma {
  color-scheme: dark;
  --bg: #100c09;
  --bg-2: #1a100c;
  --card: #1c130e;
  --inset: #24160f;
  --ink: #fff6ee;
  --muted: #f0d2c0;
  --gold: #ffb067;
  --line: rgba(255, 150, 80, 0.45);
  --accent: #ff6600;
  --accent-ink: #1a0d00;
  --danger: #ffc7c2;
  --danger-bg: rgba(255, 102, 0, 0.12);
  --warn-bg: rgba(255, 176, 103, 0.14);
  --ok: #ffd7bf;
  --shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  min-height: 100vh;
  background:
    radial-gradient(900px 420px at 10% -10%, color-mix(in srgb, var(--gold) 18%, transparent), transparent 60%),
    radial-gradient(700px 380px at 100% 0%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 55%),
    var(--bg);
  color: var(--ink);
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  line-height: 1.45;
}
a { color: var(--gold); }
a:hover { color: var(--ink); }
.wrap { width: min(720px, calc(100% - 32px)); margin: 0 auto; padding: 28px 0 48px; }
header.top { display: flex; justify-content: space-between; gap: 16px; align-items: flex-end; flex-wrap: wrap; }
.brand { text-decoration: none; color: inherit; }
.brand small { display: block; letter-spacing: 0.16em; text-transform: uppercase; color: var(--gold); font-size: 11px; }
.brand strong { font-family: Palatino, Georgia, serif; font-size: 28px; font-weight: 600; letter-spacing: -0.03em; }
.themes { display: flex; gap: 8px; }
.themes a, button.btn, a.btn {
  display: inline-flex; align-items: center; justify-content: center;
  min-height: 40px; padding: 8px 14px; border-radius: 999px;
  border: 1px solid var(--line); background: transparent; color: var(--ink);
  text-decoration: none; font: inherit; cursor: pointer;
}
.themes a[aria-current="true"], button.btn.primary, a.btn.primary {
  background: var(--accent); color: var(--accent-ink); border-color: transparent; font-weight: 650;
}
.card {
  margin-top: 22px; background: color-mix(in srgb, var(--card) 92%, transparent);
  border: 1px solid var(--line); border-radius: 22px; padding: 22px;
  box-shadow: var(--shadow);
}
h1 { font-family: Palatino, Georgia, serif; font-size: clamp(1.7rem, 4vw, 2.2rem); line-height: 1.1; margin: 0 0 8px; letter-spacing: -0.03em; }
.lede, .fine { color: var(--muted); }
.fine { font-size: 13px; }
form { display: grid; gap: 14px; margin-top: 18px; }
label { display: grid; gap: 6px; font-size: 14px; font-weight: 600; }
label span.hint, .hint { font-weight: 400; color: var(--muted); }
.row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
input, select {
  width: 100%; min-height: 48px; padding: 10px 12px; border-radius: 12px;
  border: 1px solid var(--line); background: var(--inset); color: var(--ink);
  font: inherit; font-size: 16px;
}
textarea.addr {
  width: 100%; min-height: 76px; padding: 10px 12px; border-radius: 12px;
  border: 1px solid var(--line); background: var(--inset); color: var(--ink);
  font: inherit; font-size: 16px; resize: vertical;
}
input:focus, select:focus, textarea:focus { outline: 2px solid var(--gold); outline-offset: 1px; }
button.btn { width: 100%; min-height: 48px; }
.alert { border-radius: 14px; padding: 12px 14px; margin: 12px 0; }
.alert.warn { background: var(--warn-bg); border: 1px solid var(--line); }
.alert.bad { background: var(--danger-bg); border: 1px solid color-mix(in srgb, var(--danger) 45%, transparent); color: var(--danger); }
.alert strong { color: var(--gold); }
.check { display: flex; gap: 12px; align-items: flex-start; font-weight: 500; }
.check input { width: 22px; height: 22px; min-height: 22px; margin-top: 2px; accent-color: var(--accent); }
.amount { font-size: 1.6rem; font-weight: 700; letter-spacing: -0.03em; }
.kv { display: grid; gap: 10px; margin: 8px 0 0; }
.kv div { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-bottom: 1px solid color-mix(in srgb, var(--line) 65%, transparent); padding-bottom: 8px; }
.kv dt { color: var(--muted); }
.kv dd { margin: 0; text-align: right; }
.mono, code.block {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  word-break: break-all; font-size: 14px;
}
code.block { display: block; background: var(--inset); border-radius: 12px; padding: 12px; border: 1px solid var(--line); }
.qr { width: min(240px, 70vw); margin: 8px auto; background: #fff; border-radius: 16px; padding: 10px; }
.qr svg { display: block; width: 100%; height: auto; }
.deposit { margin-top: 8px; }
html:not(:has(#ack-exact:checked)) .gated,
html:has(#ack-ltc):not(:has(#ack-ltc:checked)) .gated,
html:has(#ack-impact):not(:has(#ack-impact:checked)) .gated {
  filter: blur(7px); user-select: none;
}
.stages { list-style: none; padding: 0; margin: 12px 0 0; display: grid; gap: 8px; }
.meter { height: 8px; margin-top: 8px; border-radius: 999px; background: color-mix(in srgb, var(--line) 75%, transparent); overflow: hidden; }
.meter span { display: block; height: 100%; background: var(--gold); }
.gates, .voters { margin: 16px 0 0; padding: 0; list-style: none; display: grid; gap: 10px; }
.gates li, .voters { border: 1px solid var(--line); border-radius: 14px; padding: 10px 12px; background: var(--inset); }
.voters summary { cursor: pointer; font-weight: 650; }
.voters ul { list-style: none; padding: 8px 0 0; margin: 0; display: grid; gap: 6px; }
.voters li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px 14px; align-items: baseline; border-top: 1px solid var(--line); padding-top: 6px; }
.voters li span:last-child { text-align: right; }
.stages li { display: grid; grid-template-columns: 18px 1fr; gap: 10px; align-items: start; }
.mark { width: 14px; height: 14px; margin-top: 4px; border-radius: 50%; border: 2px solid var(--muted); }
.done .mark { background: var(--accent); border-color: var(--accent); }
.now .mark { background: var(--gold); border-color: var(--gold); }
.now { font-weight: 700; }
.waiting, .unknown { color: var(--muted); }
.unknown .mark { border-style: dashed; }
.pill { display: inline-block; border: 1px solid var(--line); border-radius: 999px; padding: 2px 8px; font-size: 12px; color: var(--gold); }
.anywhere { overflow-wrap: anywhere; }
.xmr-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
.xmr-actions .btn { width: auto; }
footer.site { margin-top: 28px; color: var(--muted); font-size: 13px; display: grid; gap: 8px; }
footer.site a.powered { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); text-decoration: none; }
footer.site a.powered:hover { color: var(--ink); }
footer.site .created { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); }
footer.site .created svg { width: 20px; height: 20px; color: #3dcc72; flex: none; }
.scans { display: grid; gap: 6px; }
.scan-row { display: flex; flex-wrap: wrap; gap: 6px; }
a.scan {
  display: inline-flex; align-items: center; gap: 6px; max-width: 100%;
  border: 1px solid var(--line); border-radius: 999px; padding: 4px 8px;
  background: var(--inset); color: var(--ink); text-decoration: none;
  font-size: 12px; font-weight: 650; line-height: 1.2;
}
a.scan span {
  border-radius: 999px; padding: 1px 6px;
  background: color-mix(in srgb, var(--gold) 28%, transparent); color: var(--gold);
}
a.scan:hover { color: var(--ink); }
.links { display: flex; gap: 14px; flex-wrap: wrap; }
.scroll { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid color-mix(in srgb, var(--line) 70%, transparent); vertical-align: top; white-space: nowrap; }
th { color: var(--muted); font-weight: 600; }
.node-head { display: flex; align-items: center; gap: 14px; }
.node-head picture {
  display: flex; flex: none; align-items: center; justify-content: center; box-sizing: border-box;
  width: 6.25rem; height: 6.25rem; aspect-ratio: 1;
  padding: 8px; border-radius: 18px; background: var(--inset);
}
.node-head img {
  display: block; width: 100%; height: 100%; max-width: none; aspect-ratio: 1;
  object-fit: contain; object-position: center;
}
@media (min-width: 24rem) {
  .node-head picture { width: min(168px, 42vw); height: min(168px, 42vw); }
}
@media (max-width: 640px) {
  .row { grid-template-columns: 1fr; }
  .wrap { width: min(100% - 24px, 720px); padding-top: 18px; }
  .card { padding: 16px; }
}
`

function themeClass(theme: NojsTheme): string {
  return theme === 'plasma' ? 'plasma' : 'dark'
}

export function documentPage(input: {
  title: string
  theme: NojsTheme
  body: string
  refreshSeconds?: number
  noindex?: boolean
  description?: string
  canonical?: string
  image?: string
  footerNote?: string
  /** Extra head markup, already escaped by the caller. */
  head?: string
}): string {
  const refresh = input.refreshSeconds ? `<meta http-equiv="refresh" content="${input.refreshSeconds}">` : ''
  const robots = input.noindex ? '<meta name="robots" content="noindex">' : ''
  const description = input.description ?? ''
  const canonical = input.canonical ?? ''
  const image = input.image ?? `${AppConfig.baseUrl}/og-image.png`
  const social =
    description && canonical && !input.noindex
      ? `<meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(canonical)}">
<meta property="og:title" content="${escapeHtml(input.title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(canonical)}">
<meta property="og:site_name" content="${escapeHtml(AppConfig.appName)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${escapeHtml(image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(input.title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${escapeHtml(image)}">`
      : ''
  return `<!DOCTYPE html>
<html lang="en" class="${themeClass(input.theme)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
${robots}
${refresh}
<title>${escapeHtml(input.title)}</title>
${social}
${input.head ?? ''}
<style>${CSS}</style>
</head>
<body>
<div class="wrap">
${input.body}
${footer(input.theme, input.footerNote)}
</div>
</body>
</html>`
}

function scanRow(): string {
  const badges = securityScanBadges(cachedObservatoryGrade())
  const links = badges
    .map(scan => {
      const label = scan.id === 'mozilla-observatory' ? ` aria-label="${escapeHtml(scan.name)}"` : ''
      return `<a class="scan" href="${escapeHtml(scan.href)}" target="_blank" rel="noopener noreferrer"${label}>${escapeHtml(scan.label)} <span>${escapeHtml(scan.score)}</span></a>`
    })
    .join('')
  return `<div class="scans"><p class="fine">Security headers and TLS scans. Mozilla Observatory is a security headers scan, read on this server.</p><div class="scan-row">${links}</div></div>`
}

function footer(theme: NojsTheme, note?: string): string {
  return `<footer class="site">
<a class="powered" href="https://thorchain.org">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 267.15 306.44" width="16" height="18" aria-hidden="true">
<path fill="currentColor" d="M0,306.44l213.93-90.1-67.67-68.63ZM78.57,79.08l67.69,68.63L267.15,0Z"/>
</svg>
<span>Powered by</span> <strong>THORChain</strong>
</a>
<span class="created">Created on <svg viewBox="0 0 64 64" aria-hidden="true"><g fill="currentColor" transform="translate(32 40)"><path d="M0 0 C-1.1 -3.4 -2.6 -6.2 -2.2 -9.4 L-3.5 -10.2 L-2.1 -12.4 L-3.6 -13.3 L-2 -15.6 L-3.3 -16.6 L-1.6 -18.8 L-2.6 -19.8 L-0.7 -22.1 L0 -24.6 L0.7 -22.1 L2.6 -19.8 L1.6 -18.8 L3.3 -16.6 L2 -15.6 L3.6 -13.3 L2.1 -12.4 L3.5 -10.2 L2.2 -9.4 C2.6 -6.2 1.1 -3.4 0 0 Z"/><path d="M0 0 C-1.1 -3.4 -2.6 -6.2 -2.2 -9.4 L-3.5 -10.2 L-2.1 -12.4 L-3.6 -13.3 L-2 -15.6 L-3.3 -16.6 L-1.6 -18.8 L-2.6 -19.8 L-0.7 -22.1 L0 -24.6 L0.7 -22.1 L2.6 -19.8 L1.6 -18.8 L3.3 -16.6 L2 -15.6 L3.6 -13.3 L2.1 -12.4 L3.5 -10.2 L2.2 -9.4 C2.6 -6.2 1.1 -3.4 0 0 Z" transform="rotate(-32) scale(0.9)"/><path d="M0 0 C-1.1 -3.4 -2.6 -6.2 -2.2 -9.4 L-3.5 -10.2 L-2.1 -12.4 L-3.6 -13.3 L-2 -15.6 L-3.3 -16.6 L-1.6 -18.8 L-2.6 -19.8 L-0.7 -22.1 L0 -24.6 L0.7 -22.1 L2.6 -19.8 L1.6 -18.8 L3.3 -16.6 L2 -15.6 L3.6 -13.3 L2.1 -12.4 L3.5 -10.2 L2.2 -9.4 C2.6 -6.2 1.1 -3.4 0 0 Z" transform="rotate(32) scale(0.9)"/><path d="M0 0 C-1.1 -3.4 -2.6 -6.2 -2.2 -9.4 L-3.5 -10.2 L-2.1 -12.4 L-3.6 -13.3 L-2 -15.6 L-3.3 -16.6 L-1.6 -18.8 L-2.6 -19.8 L-0.7 -22.1 L0 -24.6 L0.7 -22.1 L2.6 -19.8 L1.6 -18.8 L3.3 -16.6 L2 -15.6 L3.6 -13.3 L2.1 -12.4 L3.5 -10.2 L2.2 -9.4 C2.6 -6.2 1.1 -3.4 0 0 Z" transform="rotate(-64) scale(0.78)"/><path d="M0 0 C-1.1 -3.4 -2.6 -6.2 -2.2 -9.4 L-3.5 -10.2 L-2.1 -12.4 L-3.6 -13.3 L-2 -15.6 L-3.3 -16.6 L-1.6 -18.8 L-2.6 -19.8 L-0.7 -22.1 L0 -24.6 L0.7 -22.1 L2.6 -19.8 L1.6 -18.8 L3.3 -16.6 L2 -15.6 L3.6 -13.3 L2.1 -12.4 L3.5 -10.2 L2.2 -9.4 C2.6 -6.2 1.1 -3.4 0 0 Z" transform="rotate(64) scale(0.78)"/><path d="M0 0 C-1.1 -3.4 -2.6 -6.2 -2.2 -9.4 L-3.5 -10.2 L-2.1 -12.4 L-3.6 -13.3 L-2 -15.6 L-3.3 -16.6 L-1.6 -18.8 L-2.6 -19.8 L-0.7 -22.1 L0 -24.6 L0.7 -22.1 L2.6 -19.8 L1.6 -18.8 L3.3 -16.6 L2 -15.6 L3.6 -13.3 L2.1 -12.4 L3.5 -10.2 L2.2 -9.4 C2.6 -6.2 1.1 -3.4 0 0 Z" transform="rotate(-98) scale(0.58)"/><path d="M0 0 C-1.1 -3.4 -2.6 -6.2 -2.2 -9.4 L-3.5 -10.2 L-2.1 -12.4 L-3.6 -13.3 L-2 -15.6 L-3.3 -16.6 L-1.6 -18.8 L-2.6 -19.8 L-0.7 -22.1 L0 -24.6 L0.7 -22.1 L2.6 -19.8 L1.6 -18.8 L3.3 -16.6 L2 -15.6 L3.6 -13.3 L2.1 -12.4 L3.5 -10.2 L2.2 -9.4 C2.6 -6.2 1.1 -3.4 0 0 Z" transform="rotate(98) scale(0.58)"/><rect x="-1.15" y="0" width="2.3" height="16" rx="1.15"/></g></svg></span>
${scanRow()}
<div class="links">
<a href="/nojs?theme=${theme}">No-JavaScript swap</a>
<a href="/nojs/status?theme=${theme}">Track a transaction</a>
<a href="/nojs/signals?theme=${theme}">Signals</a>
<a href="/nojs/pools?theme=${theme}">Pool stats</a>
<a href="/nojs/monero?theme=${theme}">Monero status</a>
<a href="/nojs/node?theme=${theme}">${escapeHtml(MONERO_NODE_NAME)}</a>
<a href="/nojs/time-machine?theme=${theme}">Time machine</a>
<a href="/nojs/rescue?theme=${theme}">Stuck swap rescue</a>
<a href="/">Main swap</a>
<a href="/privacy">Privacy</a>
</div>
<p class="fine">${escapeHtml(note ?? 'No account. The addresses you type are used to build this quote and are not stored.')}</p>
</footer>`
}

export function htmlResponse(document: string, status = 200, headers?: Record<string, string>): Response {
  return new Response(document, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      ...NO_STORE_HEADERS,
      'referrer-policy': 'no-referrer',
      ...headers
    }
  })
}

export function themeLinks(theme: NojsTheme, path: string): string {
  const href = (next: NojsTheme) => `${path}${path.includes('?') ? '&' : '?'}theme=${next}`
  return `<nav class="themes" aria-label="Theme">
<a href="${href('forest')}" ${theme === 'forest' ? 'aria-current="true"' : ''}>Forest</a>
<a href="${href('plasma')}" ${theme === 'plasma' ? 'aria-current="true"' : ''}>Plasma</a>
</nav>`
}
