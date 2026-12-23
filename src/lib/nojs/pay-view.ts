import { AppConfig } from '@/config'
import { documentPage, themeLinks, type NojsTheme } from '@/lib/nojs/html'

const description =
  'Create a Monero pay link, or check a payment with a transaction id and transaction key. The address, amount, and key stay in the link fragment.'

export function renderPayDocument(input: { theme: NojsTheme }): string {
  const { theme } = input
  const body = `<header class="top">
<a class="brand" href="/nojs/pay?theme=${theme}"><small>Leprechaun Swap</small><strong>Monero pay link</strong></a>
${themeLinks(theme, '/nojs/pay')}
</header>
<main class="card">
<h1>Monero pay link</h1>
<p class="lede">Ask for XMR, share a payment request, and later check that the payment arrived. No account. This site does not hold funds.</p>
<div class="alert warn"><strong>JavaScript is off.</strong> The request lives in the part of the link after #, and the browser does not send that part to the server. Turn JavaScript on to build a link, show a QR code, or check a proof on this site.</div>
<h2>Make a request</h2>
<p>Open <a href="/pay">/pay</a> with JavaScript on. Enter a mainnet standard address (4…) or a subaddress (8…). An amount in XMR and a short note are optional. The page returns a shareable link, a <span class="mono">monero:</span> payment URI, and a QR code.</p>
<p>Integrated addresses are not used here. The same rule applies on the swap form.</p>
<h2>Pay</h2>
<p>Open the link, or scan the QR code with a Monero wallet. After sending, the wallet can show the transaction id and the transaction key. In <span class="mono">monero-wallet-cli</span> that key is <span class="mono">get_tx_key</span>, and only if the wallet stored it.</p>
<h2>Check a payment</h2>
<p>On <a href="/pay">/pay</a>, paste the address, the transaction id, and the transaction key. The browser checks the proof with the same math as <span class="mono">monero-wallet-cli check_tx_key</span>. The page can then share a receipt link. The recipient opens that link and checks the same proof again.</p>
<p>You can also check a proof without creating a request. Paste the address, transaction id, and transaction key.</p>
<code class="block">check_tx_key TXID TXKEY ADDRESS</code>
<p class="fine">A matching key shows that the transaction paid that address. It does not prove the coins are still unspent. This page never asks for a seed phrase, a private spend key, or a view key.</p>
<p class="fine"><a href="/pay">Open the pay link page</a> · <a href="/pay.md">Markdown</a> · <a href="/nojs/node?theme=${theme}">Leprechaun Monero Node</a></p>
<p class="fine">Monero and the Monero logo are trademarks of The Monero Project. Leprechaun Swap is not affiliated with The Monero Project.</p>
</main>`

  return documentPage({
    title: 'Monero pay link — Leprechaun Swap',
    description,
    canonical: `${AppConfig.baseUrl}/nojs/pay`,
    theme,
    body,
    footerNote: 'No account. The address, amount, note, and proof stay in the link fragment and are not stored.'
  })
}
