import { AppConfig } from '@/config'

export type FaqEntry = {
  question: string
  answer: string
}

export const faqEntries: FaqEntry[] = [
  {
    question: 'How does a swap work?',
    answer:
      'Pick the asset you send and the asset you want back. The quote shows an estimate before you commit. Connect a wallet and sign the transaction yourself, or skip the connection and send the exact amount shown to a deposit address. The asset you receive arrives on its own chain. This site does not take custody of the funds and does not hold your keys.'
  },
  {
    question: 'Do I need an account?',
    answer:
      'No. There is no sign-up and no identity check. You use a wallet you control. Nobody operating this site will ask for a seed phrase, a private key, or a wallet backup.'
  },
  {
    question: 'What are the fees?',
    answer:
      'A swap can include a network fee on the chain you send from, a liquidity fee paid to the pools, and a network cost to deliver the asset you receive. This interface can also add an interface fee. The quote itemises what applies to that route before you confirm. There is no account fee and no subscription. Amounts move with the route, so this page does not list fixed prices.'
  },
  {
    question: 'How long does a swap take?',
    answer:
      'It depends on the chains in the route. The quote includes an estimate for that pair. A slower chain holds the swap up; a faster one finishes sooner. Treat the estimate as a guide, not a promise.'
  },
  {
    question: 'What if a swap fails or needs a refund?',
    answer:
      'If the swap cannot complete, a refund goes to the refund address when the network can return the funds. Check that address before you confirm. Quotes and deposit addresses expire, so use the latest one and do not send twice. History shows whether a swap is pending, complete, or refunded. A refund takes as long as the chain it returns on.'
  },
  {
    question: 'Which wallets can I use?',
    answer:
      'You can connect MetaMask, Phantom, Trust Wallet, Brave Wallet, Rabby, Binance Wallet, Exodus, OKX, Keplr, TronLink, Vultisig, Ledger, Trezor, or a keystore. WalletConnect is listed when it is turned on for the site. You can also swap without connecting: send the amount shown to the deposit address from any wallet you control.'
  },
  {
    question: 'Can I swap with JavaScript turned off?',
    answer:
      'Yes. /nojs is a server-rendered swap. It loads no scripts and sets no cookies. You choose the assets, the amount, and the address, and the server returns the quote: the expected output, the fees, the deposit address, the memo, and a QR code drawn in the page. Tor Browser on the Safest setting can use it. A transaction hash can be checked at /nojs/status, which reloads on its own. That page does not offer Monero swaps.'
  }
]

export function faqJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${AppConfig.baseUrl}/faq#faq`,
    url: `${AppConfig.baseUrl}/faq`,
    isPartOf: { '@id': `${AppConfig.baseUrl}/#website` },
    mainEntity: faqEntries.map(entry => ({
      '@type': 'Question',
      name: entry.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: entry.answer
      }
    }))
  }
}

export const faqMarkdown = `# FAQ

${faqEntries.map(entry => `## ${entry.question}\n\n${entry.answer}`).join('\n\n')}

- Swap: ${AppConfig.baseUrl}/
- This page: ${AppConfig.baseUrl}/faq
`
