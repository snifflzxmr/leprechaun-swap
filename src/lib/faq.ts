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
    question: 'What if a swap looks stuck?',
    answer:
      'Open /rescue and paste the inbound transaction hash. You can also add the deposit address, the memo, and the amount if that is all you have. The page reads the public THORChain record and explains the usual cases: not observed yet, waiting on confirmations, a dust amount or an amount under the outbound fee, a missing or unusable memo, a price-limit refund, a refund back to the sending address, a halted chain or paused signing, an outbound sitting in the queue or the delay window, a streaming swap still running, a retired vault address, a refund that went to an exchange, a router deposit on Ethereum-style chains, or an asset with no available pool. It tells you what you can do, including a message you can copy to an exchange. If the record is not enough, it says so and lists what to check. It does not hold funds, it does not move funds, and it does not charge a fee. It will never ask for a seed phrase or a private key. The same reading is at /nojs/rescue with JavaScript off.'
  },
  {
    question: 'What if a swap fails or needs a refund?',
    answer:
      'If the swap cannot complete, a refund goes to the refund address when the network can return the funds. Check that address before you confirm. Quotes and deposit addresses expire, so use the latest one and do not send twice. History shows whether a swap is pending, complete, or refunded. A refund takes as long as the chain it returns on.'
  },
  {
    question: 'Which wallets can I use?',
    answer:
      'You can connect MetaMask, Phantom, Trust Wallet, Brave Wallet, Rabby, Binance Wallet, Exodus, OKX, Keplr, TronLink, Vultisig, Ledger, Trezor, or a keystore. WalletConnect is listed when it is turned on for the site, and THORWallet is listed as a WalletConnect option. You can also swap without connecting: send the amount shown to the deposit address from any wallet you control.'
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
