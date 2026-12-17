import { AppConfig } from '@/config'

// Private-tab guides. XMR and ZANO on this site are third-party routes through
// kyc.rip, limited to providers rated no-KYC and no-logs. They are not THORChain pools.

export interface GuideFaq {
  question: string
  answer: string
}

export interface GuideAction {
  href: string
  label: string
}

export interface GuideSection {
  heading: string
  paragraphs: readonly string[]
}

export interface GuidePage {
  slug: string
  title: string
  description: string
  notice: string
  intro: readonly string[]
  sections: readonly GuideSection[]
  faqs: readonly GuideFaq[]
  actions: readonly GuideAction[]
  related: readonly string[]
  blurb: string
}

const NOTICE =
  'XMR and ZANO on Leprechaun Swap are on the Private tab. Each swap is sent to a third-party instant exchange that kyc.rip rates no-KYC and no-logs (A/A). That exchange holds the coins while the swap is open. The rating is not a guarantee. This is not a THORChain swap. Native THORChain Monero swaps are not live.'

export const GUIDES: readonly GuidePage[] = [
  {
    slug: 'private-xmr',
    title: 'How private XMR swaps work',
    description:
      'How a Monero swap on Leprechaun Swap is routed: the Private tab, a third-party exchange kyc.rip rates no-KYC and no-logs, and no account on this site. Not a THORChain Monero swap.',
    notice: NOTICE,
    intro: [
      'A private XMR swap on this site does not open an account and does not ask for an identity document. You pick the pair on the Private tab, read the quote, and send the deposit to the address the order returns. The coins move through a third-party instant exchange for the few minutes of that swap.',
      'The exchange is chosen from the routes kyc.rip returns. This site keeps only routes kyc.rip rates A for KYC and A for logs. Anything else is dropped. The provider name on the quote is the name kyc.rip returned. It is not hardcoded, and the rating is not a guarantee.'
    ],
    sections: [
      {
        heading: 'What you do',
        paragraphs: [
          'Open the swap form with the Private tab selected. Choose what you send and XMR, or XMR and what you want to receive. Enter an amount. The form asks this site for a quote. The browser does not call kyc.rip. The server does, and it sends the request with kyc=A and log=A.',
          'The quote shows the estimated amount out, the provider, and the no-KYC and no-logs ratings. A private swap is priced when the exchange confirms the deposit, so the amount you receive can differ from the quote. There is no fixed-rate switch on this tab.',
          'Confirming opens an order. The deposit address appears when the exchange returns it. You send the deposit from a wallet you control. Nothing on this site signs a Monero transaction. If you are selling XMR, the screen shows the exchange address and a monero: link that includes the amount. A payout address must be a mainnet standard address, a subaddress, or an integrated address.'
        ]
      },
      {
        heading: 'What this site does not do',
        paragraphs: [
          'There is no account, no balance left on the site, and no identity check run by Leprechaun Swap. The tracking secret for the order stays in the browser. The server does not store the address, the trade id, or that secret.',
          'Native THORChain Monero swaps are not live. The page at /monero reads the public steps toward an XMR pool and does not open one. A quote on the Private tab does not mean that pool is open.'
        ]
      }
    ],
    faqs: [
      {
        question: 'Do I create an account or pass KYC?',
        answer:
          'Not on Leprechaun Swap. The Private tab only uses exchanges kyc.rip rates as no-KYC and no-logs. That rating is kyc.rip’s, and it is not a guarantee. This site does not ask for your name or an identity document.'
      },
      {
        question: 'Is this a THORChain Monero swap?',
        answer:
          'No. XMR on the Private tab is a third-party route via kyc.rip. Native THORChain Monero swaps are not live.'
      },
      {
        question: 'Who holds the coins?',
        answer:
          'The instant exchange named on the quote holds them while the swap is open. Leprechaun Swap does not hold a balance for you. You do not leave coins in an account here.'
      }
    ],
    actions: [
      { href: '/sell-XMR-buy-BTC?private=true', label: 'Open XMR to BTC on the Private tab' },
      { href: '/guides/kyc-rip-ratings', label: 'What the A/A rating means' }
    ],
    related: ['btc-xmr', 'eth-sol-to-xmr', 'kyc-rip-ratings', 'not-a-custodian'],
    blurb: 'Private-tab XMR, through an A/A exchange kyc.rip names on the quote.'
  },
  {
    slug: 'btc-xmr',
    title: 'Swap BTC and XMR',
    description:
      'Swap native bitcoin and Monero on the Private tab. The route is a third-party exchange kyc.rip rates no-KYC and no-logs. No account. Not a THORChain Monero swap.',
    notice: NOTICE,
    intro: [
      'Bitcoin and Monero are different networks. A bitcoin address starts with bc1, 1, or 3. A Monero address is a long string starting with 4 or 8, or an integrated address. Sending one coin to the other coin’s address does not complete a swap.',
      'On Leprechaun Swap this pair is a Private-tab route. You sell native bitcoin and receive XMR, or you sell XMR and receive native bitcoin. The form opens with the assets selected when you use the links below. The quote for your amount is on the form. This page does not publish a rate.'
    ],
    sections: [
      {
        heading: 'Bitcoin to Monero',
        paragraphs: [
          'You send native bitcoin. The XMR is paid to a Monero address you enter: a mainnet standard address, a subaddress, or an integrated address. The deposit details come from the order, after you confirm. Check the address before you send. This site cannot redirect a payout after it is sent.'
        ]
      },
      {
        heading: 'Monero to bitcoin',
        paragraphs: [
          'Selling XMR is not signed in a wallet on this site. The deposit screen shows the exchange’s Monero address and a monero: link that includes the amount. The bitcoin is paid to a Bitcoin address you control. If that address is held by an exchange, crediting it is up to that exchange.'
        ]
      }
    ],
    faqs: [
      {
        question: 'Which bitcoin does this accept?',
        answer:
          'Native bitcoin on the Bitcoin network. A token on another chain that tracks the bitcoin price is a different asset. Sending it to the deposit address will not start this swap.'
      },
      {
        question: 'Is the rate locked?',
        answer:
          'No. A private swap is priced when the exchange confirms the deposit, so the amount you receive can differ from the quote on the form. This site does not offer a fixed-rate switch for A/A routes.'
      },
      {
        question: 'Is this THORChain?',
        answer:
          'No. BTC and XMR on the Private tab go through a third-party exchange kyc.rip rates no-KYC and no-logs. Native THORChain Monero swaps are not live.'
      }
    ],
    actions: [
      { href: '/sell-BTC-buy-XMR?private=true', label: 'Swap BTC to XMR' },
      { href: '/sell-XMR-buy-BTC?private=true', label: 'Swap XMR to BTC' }
    ],
    related: ['private-xmr', 'eth-sol-to-xmr', 'zano', 'kyc-rip-ratings'],
    blurb: 'Native bitcoin and Monero, both directions, on the Private tab.'
  },
  {
    slug: 'eth-sol-to-xmr',
    title: 'Swap ETH or SOL to XMR',
    description:
      'Swap native ether or native SOL for Monero on the Private tab. Third-party exchanges kyc.rip rates no-KYC and no-logs. No account. Not a THORChain Monero swap.',
    notice: NOTICE,
    intro: [
      'Ether, SOL, and Monero each have their own address. An Ethereum address starts with 0x. A Solana address is a base58 string. A Monero address is not either of those. The form asks for a Monero payout address when XMR is what you receive.',
      'Both routes are Private-tab swaps. You send native ETH or native SOL. The XMR is paid by a third-party instant exchange that kyc.rip rates A/A. You can connect a wallet and sign the deposit, or send it yourself from a wallet you already use. There is no account to open.'
    ],
    sections: [
      {
        heading: 'From Ethereum',
        paragraphs: [
          'The ETH in this guide is native ether, the coin that pays for transactions on Ethereum. Do not send an ERC-20 token in its place. The amount and the deposit address come from the quote and the order. USDC or USDT to XMR, if a route exists, is a different pair on the same Private tab. This page does not promise that every token has an A/A route.'
        ]
      },
      {
        heading: 'From Solana',
        paragraphs: [
          'You send native SOL. The order’s deposit address is a Solana address, and a payment id, when the exchange requires one, stays on the screen until the deposit is confirmed. The XMR arrives at the Monero address you entered. The same screen is used for the other private pairs.'
        ]
      }
    ],
    faqs: [
      {
        question: 'Can I start from a wallet I already have?',
        answer:
          'Yes. Connect a wallet that can sign on Ethereum or Solana, or skip the connection and send the deposit from a wallet you control. This site does not hold your keys and does not sign Monero.'
      },
      {
        question: 'Where is the amount out shown?',
        answer:
          'On the swap form, for the amount you type. It is an estimate. The exchange prices the swap when it confirms the deposit. This page does not lock a rate, a fee, or a time.'
      },
      {
        question: 'Does a quote mean THORChain has an XMR pool?',
        answer:
          'No. The Private tab does not use a THORChain pool. Native THORChain Monero swaps are not live. The launch tracker is a separate page and does not place this order.'
      }
    ],
    actions: [
      { href: '/sell-ETH-buy-XMR?private=true', label: 'Swap ETH to XMR' },
      { href: '/sell-SOL-buy-XMR?private=true', label: 'Swap SOL to XMR' }
    ],
    related: ['private-xmr', 'btc-xmr', 'kyc-rip-ratings', 'not-a-custodian'],
    blurb: 'Native ETH or SOL in, Monero out, on the Private tab.'
  },
  {
    slug: 'zano',
    title: 'Private Zano swaps',
    description:
      'Swap BTC to ZANO, or ZANO to XMR, on the Private tab. Native Zano through exchanges kyc.rip rates no-KYC and no-logs. Not a THORChain swap.',
    notice: NOTICE,
    intro: [
      'ZANO on Leprechaun Swap is native Zano, the coin kyc.rip lists as ticker zano on Mainnet. It is only on the Private tab. THORChain does not list ZANO, so it is not on the Swap or Limit tabs, and a ZANO quote is not a THORChain swap.',
      'The route is the same kind as private XMR: a third-party instant exchange that kyc.rip rates no-KYC and no-logs. The provider is the one on the quote. A pair with no A/A route fails with that message. Pairs are not hidden.'
    ],
    sections: [
      {
        heading: 'Bitcoin to Zano',
        paragraphs: [
          'You send native bitcoin. ZANO is paid to a Zano address you enter. The form checks the address before the order is opened. A payout address is a mainnet standard address, an integrated address, or an auxiliary address. Zano amounts use 12 decimal places. The quote string is the one the exchange returned.'
        ]
      },
      {
        heading: 'Zano to Monero',
        paragraphs: [
          'Selling ZANO is not signed in a wallet on this site. The deposit screen shows the exchange address, a zano: link, and any payment id the exchange returns. XMR is paid to a Monero address you control. Both assets on this route are third-party. Neither one is a THORChain pool.'
        ]
      }
    ],
    faqs: [
      {
        question: 'Is ZANO a THORChain asset?',
        answer:
          'No. THORChain does not list ZANO. It appears only on the Private tab, as a kyc.rip route rated no-KYC and no-logs. The rating is not a guarantee.'
      },
      {
        question: 'Can I swap ZANO to XMR without an account?',
        answer:
          'Yes. There is no sign-up on this site and no identity check. You send the deposit for that one order. You do not leave a balance in an account.'
      },
      {
        question: 'What if no route is available?',
        answer:
          'The form says that no no-KYC, no-log route is available for the pair. It does not substitute a provider with a weaker rating.'
      }
    ],
    actions: [
      { href: '/sell-BTC-buy-ZANO?private=true', label: 'Swap BTC to ZANO' },
      { href: '/sell-ZANO-buy-XMR?private=true', label: 'Swap ZANO to XMR' }
    ],
    related: ['private-xmr', 'btc-xmr', 'kyc-rip-ratings', 'not-a-custodian'],
    blurb: 'Native Zano on the Private tab: BTC to ZANO, and ZANO to XMR.'
  },
  {
    slug: 'kyc-rip-ratings',
    title: 'What kyc.rip A/A means',
    description:
      'How Leprechaun Swap uses kyc.rip ratings: only providers graded A for no KYC and A for no logs. The browser never calls kyc.rip. The rating is not a guarantee.',
    notice: NOTICE,
    intro: [
      'kyc.rip grades instant exchanges on KYC and on logs. Grade A for KYC means that provider is listed as no-KYC. Grade A for logs means it is listed as no-logs. The letters are kyc.rip’s. This site does not invent a second grade.',
      'Every private estimate asks for kyc=A and log=A. A route that is not both is dropped before it can become the quote you see. The server does that filtering. The browser never calls api.kyc.rip, and the API key, when one is set, stays on the server.'
    ],
    sections: [
      {
        heading: 'What the quote is telling you',
        paragraphs: [
          'The provider name is read from the route kyc.rip returned. It can change from one quote to the next. The screen also shows the two A ratings and says the rating is not a guarantee. The exchange named there holds the coins while the order is open.',
          'A route can carry a fixed flag. On the A/A routes this site asks for, that flag has been false: the swap is priced when the deposit is confirmed, and the amount out can move. This site does not offer a fixed rate unless an A/A route actually returns one. It does not label a floating quote as fixed.'
        ]
      },
      {
        heading: 'What the rating is not',
        paragraphs: [
          'An A/A rating is not a promise that an exchange has never asked for identity, never kept a record, or will complete your swap. It is not a review by Leprechaun Swap, and it is not a THORChain property. If you want the written grades, they are kyc.rip’s.',
          'XMR and ZANO use this filter the same way as the other private pairs. Neither asset is a live THORChain pool on this site.'
        ]
      }
    ],
    faqs: [
      {
        question: 'Can I pick a provider with a weaker grade?',
        answer:
          'No. The request sets kyc and log to A, and the server drops anything else. There is no control on the page to loosen that.'
      },
      {
        question: 'Does my browser talk to kyc.rip?',
        answer:
          'No. The page calls this site. The server calls kyc.rip. Addresses and amounts for the order are sent so the route can be priced and opened. The tracking secret stays in the browser.'
      },
      {
        question: 'Does A/A mean the rate is fixed?',
        answer:
          'No. A/A is the KYC and log grade. The rate on these routes is floating: the exchange prices the swap when it confirms the deposit.'
      }
    ],
    actions: [
      { href: '/sell-BTC-buy-XMR?private=true', label: 'Open a private quote' },
      { href: 'https://kyc.rip', label: 'kyc.rip' }
    ],
    related: ['private-xmr', 'not-a-custodian', 'btc-xmr', 'zano'],
    blurb: 'Only providers kyc.rip rates A for no KYC and A for no logs.'
  },
  {
    slug: 'not-a-custodian',
    title: 'How this differs from a custodial exchange',
    description:
      'Leprechaun Swap does not open an account or hold a balance. Native swaps are THORChain and Maya. A private swap is one trade with a third-party exchange, not an account you log into.',
    notice: NOTICE,
    intro: [
      'A custodial exchange asks you to open an account, pass a check, and leave a balance in their books. Leprechaun Swap does not. There is no sign-up, no identity document, and no balance stored for you on this site.',
      'Native swaps are priced and settled by THORChain or Maya Protocol. You sign from a wallet you control, or you send a deposit yourself for that one swap. The interface is powered by THORChain. The coins are not sitting in an account here between swaps.'
    ],
    sections: [
      {
        heading: 'The Private tab is different, and it says so',
        paragraphs: [
          'A private swap leaves THORChain and Maya. It is one order with a third-party instant exchange that kyc.rip rates no-KYC and no-logs. That exchange holds the coins for the few minutes the order is open. You do not log into the exchange through this site, and you do not keep a balance there through this site. When the order finishes, there is nothing left on an account here.',
          'XMR and ZANO exist only on that tab. They are not THORChain assets on this interface. Native THORChain Monero swaps are not live. The launch tracker at /monero is a status page. It does not place the private order.'
        ]
      },
      {
        heading: 'What stays on the device',
        paragraphs: [
          'The wallet you connect, recent swaps, and the private order’s tracking secret stay in this browser. You can turn history off or clear it. This site does not ask for an email address and does not run a mailing list. The privacy page and the proof page say what the software handles and what it does not.'
        ]
      }
    ],
    faqs: [
      {
        question: 'Do you hold my coins?',
        answer:
          'Leprechaun Swap does not hold a balance for you. On a native swap, you sign or you send the deposit for that swap. On a private swap, the third-party exchange named on the quote holds the coins while that order is open.'
      },
      {
        question: 'Can I withdraw a balance later?',
        answer:
          'There is no balance to withdraw. Each swap is its own send. Nothing is left in an account on this site when the swap completes.'
      },
      {
        question: 'Where is the proof page?',
        answer:
          'The proof of privacy page describes what this site handles, which build is deployed, and the PGP-signed warrant canary. It is linked from the footer.'
      }
    ],
    actions: [
      { href: '/privacy', label: 'Privacy' },
      { href: '/privacy-proof', label: 'Proof of privacy' },
      { href: '/', label: 'Open the swap form' }
    ],
    related: ['private-xmr', 'kyc-rip-ratings', 'btc-xmr', 'zano'],
    blurb: 'No account and no balance on this site. A private swap is one third-party trade.'
  }
]

const bySlug = new Map(GUIDES.map(page => [page.slug, page]))

export function guideBySlug(slug: string): GuidePage | undefined {
  return bySlug.get(slug)
}

export function guidePath(page: GuidePage): string {
  return `/guides/${page.slug}`
}

export function guideMarkdown(page: GuidePage, baseUrl = AppConfig.baseUrl): string {
  const related = page.related
    .map(slug => bySlug.get(slug))
    .filter((item): item is GuidePage => !!item)
    .map(item => `- [${item.title}](${baseUrl}${guidePath(item)})`)
    .join('\n')
  const actions = page.actions.map(action => `- [${action.label}](${action.href.startsWith('http') ? action.href : `${baseUrl}${action.href}`})`).join('\n')
  const sections = page.sections.map(section => `## ${section.heading}\n\n${section.paragraphs.join('\n\n')}`).join('\n\n')
  const faqs = page.faqs.map(faq => `### ${faq.question}\n\n${faq.answer}`).join('\n\n')

  return `# ${page.title}

${page.description}

${page.notice}

${page.intro.join('\n\n')}

${sections}

## Open the form

${actions}

The form shows the quote for the amount you enter. This page does not publish a rate, a fee, or a settlement time.

## Questions

${faqs}

## Related

${related}
`
}

export function guidesIndexMarkdown(baseUrl = AppConfig.baseUrl): string {
  const lines = GUIDES.map(page => `- [${page.title}](${baseUrl}${guidePath(page)}) — ${page.blurb}`).join('\n')
  return `# Guides — Leprechaun Swap

Private-tab guides for Monero and Zano, the kyc.rip A/A filter, and how this site differs from a custodial exchange.

XMR and ZANO swaps are third-party routes through exchanges kyc.rip rates no-KYC and no-logs. They are not THORChain swaps. Native THORChain Monero swaps are not live.

${lines}

- [Swap form](${baseUrl}/)
- [Monero launch tracker](${baseUrl}/monero)
- [Privacy](${baseUrl}/privacy)
`
}
