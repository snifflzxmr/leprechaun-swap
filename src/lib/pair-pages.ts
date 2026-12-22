// Curated landing pages for high-intent pairs. Standard pages open the native
// swap form. XMR pages open the Private tab: those routes go through exchanges
// kyc.rip rates no-KYC and no-logs, and they are not native-protocol swaps.
// USDC and USDT here are the Ethereum tokens (ETH.USDC and ETH.USDT). Slugs
// match useUrlParams: a native coin uses its ticker, and RUNE uses its full
// identifier because its chain is not "RUNE". Denied assets never get a page.

import { pairRouteBySlug, pairRouteFromPathname } from './pair-slugs.ts'

export { isDeniedPairSlug, pairRouteBySlug, pairRouteFromPathname } from './pair-slugs.ts'

export interface PairAsset {
  ticker: string
  name: string
  slug: string
}

export interface PairFaq {
  question: string
  answer: string
}

export type PairMode = 'standard' | 'private'

export interface PairPage {
  slug: string
  sell: PairAsset
  buy: PairAsset
  title: string
  description: string
  intro: readonly [string, string]
  faqs: readonly PairFaq[]
  related: readonly string[]
  blurb: string
  mode?: PairMode
}

const btc: PairAsset = { ticker: 'BTC', name: 'Bitcoin', slug: 'BTC' }
const eth: PairAsset = { ticker: 'ETH', name: 'Ether', slug: 'ETH' }
const sol: PairAsset = { ticker: 'SOL', name: 'Solana', slug: 'SOL' }
const ltc: PairAsset = { ticker: 'LTC', name: 'Litecoin', slug: 'LTC' }
const doge: PairAsset = { ticker: 'DOGE', name: 'Dogecoin', slug: 'DOGE' }
const bch: PairAsset = { ticker: 'BCH', name: 'Bitcoin Cash', slug: 'BCH' }
const usdc: PairAsset = { ticker: 'USDC', name: 'USDC on Ethereum', slug: 'ETH.USDC' }
const usdt: PairAsset = { ticker: 'USDT', name: 'USDT on Ethereum', slug: 'ETH.USDT' }
const rune: PairAsset = { ticker: 'RUNE', name: 'RUNE', slug: 'THOR.RUNE' }
const xmr: PairAsset = { ticker: 'XMR', name: 'Monero', slug: 'XMR' }

export const PAIR_PAGES: readonly PairPage[] = [
  {
    slug: 'btc-to-xmr',
    sell: btc,
    buy: xmr,
    mode: 'private',
    title: 'Swap BTC to XMR',
    description:
      'Swap native Bitcoin for Monero on the Private tab. No account and no KYC. The form opens with BTC and XMR already selected on a no-KYC, no-log route.',
    intro: [
      'This page opens the Private tab with bitcoin to sell and Monero to buy. The route is a third-party exchange that kyc.rip rates no-KYC and no-logs. It is not a native-protocol swap, and this site does not take custody of either coin.',
      'You send bitcoin to the deposit the form shows, and XMR is paid to a Monero address you enter. There is no account to open. The quote for your amount is on the form. This page does not publish a rate.'
    ],
    faqs: [
      {
        question: 'Is this a native Monero pool swap?',
        answer:
          'No. XMR on this page is a Private-tab route through an exchange rated no-KYC and no-logs. Native-protocol Monero swaps are a separate path and are not what this page opens.'
      },
      {
        question: 'What bitcoin do I send?',
        answer:
          'Native bitcoin on the Bitcoin network, in the amount and to the deposit address the quote shows. Do not reuse an old deposit.'
      },
      {
        question: 'Do I need an account or an identity check?',
        answer:
          'No. There is no sign-up and no KYC on this site. The Private tab only uses routes rated no-KYC and no-logs. You keep the wallet that sends the bitcoin and the address that receives the XMR.'
      }
    ],
    related: ['xmr-to-btc', 'eth-to-xmr', 'ltc-to-xmr', 'btc-to-eth'],
    blurb: 'Private-tab route: native bitcoin in, Monero out. No account.'
  },
  {
    slug: 'eth-to-xmr',
    sell: eth,
    buy: xmr,
    mode: 'private',
    title: 'Swap ETH to XMR',
    description:
      'Swap native Ether for Monero on the Private tab. No account and no KYC. The form opens with ETH and XMR selected on a no-KYC, no-log route.',
    intro: [
      'Ether starts on Ethereum. Monero arrives on its own network, at an address that does not look like a 0x address. This page opens the Private tab for that pair. The route uses an exchange kyc.rip rates no-KYC and no-logs.',
      'You do not create an account here. Send the ether the quote asks for, or sign from a wallet you control. The form is where the current output is shown. This page does not quote a price.'
    ],
    faqs: [
      {
        question: 'Which ether does this swap take?',
        answer: 'Native ether on Ethereum. An ERC-20 token labeled ETH is a different asset and will not match this quote.'
      },
      {
        question: 'Where does the XMR arrive?',
        answer: 'At the Monero address you enter on the form. Use an address you control. This site cannot redirect a payout after it is sent.'
      },
      {
        question: 'Is the Private tab the same as a standard swap?',
        answer:
          'No. Standard swaps use the native protocols. This pair uses the Private tab and only routes rated no-KYC and no-logs.'
      }
    ],
    related: ['xmr-to-eth', 'btc-to-xmr', 'usdt-to-xmr', 'eth-to-btc'],
    blurb: 'Private-tab route: native ether in, Monero out.'
  },
  {
    slug: 'sol-to-xmr',
    sell: sol,
    buy: xmr,
    mode: 'private',
    title: 'Swap SOL to XMR',
    description:
      'Swap native SOL for Monero on the Private tab. No account and no KYC. The form opens with SOL and XMR selected on a no-KYC, no-log route.',
    intro: [
      'SOL is the native coin of Solana. This page opens the Private tab with SOL to sell and XMR to buy. The route is an exchange kyc.rip rates no-KYC and no-logs, not a native-protocol pool.',
      'There is no account and no identity check on this site. The form shows the deposit and the quote for the amount you enter. This page does not publish a rate.'
    ],
    faqs: [
      {
        question: 'What do I send?',
        answer: 'Native SOL from a Solana address you control, in the amount the quote specifies.'
      },
      {
        question: 'Can I receive XMR at a Solana address?',
        answer: 'No. Monero is paid to a Monero address. A Solana address will not receive this payout.'
      },
      {
        question: 'Do I have to connect a wallet?',
        answer: 'No. A Private-tab swap is paid to a deposit address. Connecting a wallet is optional. Neither path creates an account.'
      }
    ],
    related: ['xmr-to-sol', 'btc-to-xmr', 'eth-to-xmr', 'sol-to-btc'],
    blurb: 'Private-tab route: native SOL in, Monero out.'
  },
  {
    slug: 'ltc-to-xmr',
    sell: ltc,
    buy: xmr,
    mode: 'private',
    title: 'Swap LTC to XMR',
    description:
      'Swap native Litecoin for Monero on the Private tab. No account and no KYC. The form opens with LTC and XMR selected on a no-KYC, no-log route.',
    intro: [
      'Litecoin and Monero are different coins on different networks. This page opens the Private tab for LTC to XMR through an exchange kyc.rip rates no-KYC and no-logs.',
      'You keep your own wallet. There is no sign-up. Read the quote on the form before you send. This page does not state a price or a settlement time.'
    ],
    faqs: [
      {
        question: 'Which litecoin do I send?',
        answer: 'Native litecoin on the Litecoin network. The deposit details on the form belong to the quote you just requested.'
      },
      {
        question: 'What address receives the XMR?',
        answer: 'A Monero address you control. A Litecoin address cannot receive that payout.'
      },
      {
        question: 'Is there a KYC check?',
        answer: 'No. This site has no account and no identity check. The Private tab only uses routes rated no-KYC and no-logs.'
      }
    ],
    related: ['xmr-to-ltc', 'btc-to-xmr', 'ltc-to-btc', 'btc-to-ltc'],
    blurb: 'Private-tab route: native litecoin in, Monero out.'
  },
  {
    slug: 'usdt-to-xmr',
    sell: usdt,
    buy: xmr,
    mode: 'private',
    title: 'Swap USDT to XMR',
    description:
      'Swap USDT on Ethereum for Monero on the Private tab. No account and no KYC. The form opens with Ethereum USDT and XMR selected.',
    intro: [
      'The USDT on this page is the token on Ethereum, not Tron USDT. This page opens the Private tab with that token to sell and XMR to buy, on a route kyc.rip rates no-KYC and no-logs.',
      'You do not open an account. The form quotes the output for the amount you enter. This page does not publish a dollar price for USDT or for XMR.'
    ],
    faqs: [
      {
        question: 'Is this Tron USDT?',
        answer: 'No. This page selects USDT on Ethereum. Tron USDT is a different token. The send uses an Ethereum wallet that can transfer that token.'
      },
      {
        question: 'Where does the Monero go?',
        answer: 'To the Monero address you enter. Check it before you send the USDT. A payout cannot be recalled from this site.'
      },
      {
        question: 'Do I need to register?',
        answer: 'No. There is no account and no identity check. You use a wallet you control.'
      }
    ],
    related: ['usdc-to-xmr', 'eth-to-xmr', 'btc-to-xmr', 'btc-to-usdt'],
    blurb: 'Private-tab route: Ethereum USDT in, Monero out.'
  },
  {
    slug: 'usdc-to-xmr',
    sell: usdc,
    buy: xmr,
    mode: 'private',
    title: 'Swap USDC to XMR',
    description:
      'Swap USDC on Ethereum for Monero on the Private tab. No account and no KYC. The form opens with Ethereum USDC and XMR selected.',
    intro: [
      'This pair sells USDC on Ethereum and buys Monero. The page opens the Private tab. The route is an exchange kyc.rip rates no-KYC and no-logs. USDC on another chain is a different asset.',
      'There is no account to create. Enter an amount on the form to see the current output. This page does not promise a dollar value or a fee.'
    ],
    faqs: [
      {
        question: 'Is this USDC on Ethereum?',
        answer: 'Yes. The form selects Ethereum USDC. USDC issued on another chain is not the asset this page describes.'
      },
      {
        question: 'What arrives?',
        answer: 'Monero, at the Monero address you enter. An Ethereum address will not receive XMR.'
      },
      {
        question: 'Is a KYC check part of the swap?',
        answer: 'No. This site does not run an identity check. The Private tab only keeps routes rated no-KYC and no-logs.'
      }
    ],
    related: ['usdt-to-xmr', 'eth-to-xmr', 'btc-to-xmr', 'btc-to-usdc'],
    blurb: 'Private-tab route: Ethereum USDC in, Monero out.'
  },
  {
    slug: 'xmr-to-btc',
    sell: xmr,
    buy: btc,
    mode: 'private',
    title: 'Swap XMR to BTC',
    description:
      'Swap Monero for native Bitcoin on the Private tab. No account and no KYC. The form opens with XMR and BTC selected on a no-KYC, no-log route.',
    intro: [
      'This page opens the Private tab with Monero to sell and bitcoin to buy. You send XMR to the deposit the form shows. Bitcoin is paid to a Bitcoin address you enter. The route uses an exchange kyc.rip rates no-KYC and no-logs.',
      'No wallet on this site signs a Monero send. The deposit screen is the swap. There is no account and no identity check. This page does not publish a rate.'
    ],
    faqs: [
      {
        question: 'How do I send the XMR?',
        answer:
          'The form shows a Monero deposit address and the amount. You send from a wallet you control. This site never asks for a seed phrase.'
      },
      {
        question: 'Where is the bitcoin paid?',
        answer: 'To the Bitcoin address you enter, typically starting with bc1, 1, or 3. Use an address you control.'
      },
      {
        question: 'Is this a native-protocol swap?',
        answer: 'No. This is a Private-tab route. Native-protocol Monero swaps are a separate path and are not what this page opens.'
      }
    ],
    related: ['btc-to-xmr', 'xmr-to-eth', 'xmr-to-ltc', 'eth-to-btc'],
    blurb: 'Private-tab route: Monero in, native bitcoin out.'
  },
  {
    slug: 'xmr-to-eth',
    sell: xmr,
    buy: eth,
    mode: 'private',
    title: 'Swap XMR to ETH',
    description:
      'Swap Monero for native Ether on the Private tab. No account and no KYC. The form opens with XMR and ETH selected on a no-KYC, no-log route.',
    intro: [
      'Selling Monero for ether opens the Private tab with XMR and ETH already selected. You send XMR to the quoted deposit. Ether is paid to an Ethereum address that starts with 0x. The route is rated no-KYC and no-logs.',
      'You do not create an account. The form shows the current output for your amount. This page does not quote a price.'
    ],
    faqs: [
      {
        question: 'What do I send?',
        answer: 'Monero, to the deposit address the form shows for this quote. Do not reuse an older deposit.'
      },
      {
        question: 'Where does the ether arrive?',
        answer: 'At the Ethereum address you enter. It should start with 0x and be an address you control.'
      },
      {
        question: 'Do I need an account?',
        answer: 'No. There is no sign-up and no KYC on this site. The Private tab only uses routes rated no-KYC and no-logs.'
      }
    ],
    related: ['eth-to-xmr', 'xmr-to-btc', 'xmr-to-sol', 'btc-to-eth'],
    blurb: 'Private-tab route: Monero in, native ether out.'
  },
  {
    slug: 'xmr-to-sol',
    sell: xmr,
    buy: sol,
    mode: 'private',
    title: 'Swap XMR to SOL',
    description:
      'Swap Monero for native SOL on the Private tab. No account and no KYC. The form opens with XMR and SOL selected on a no-KYC, no-log route.',
    intro: [
      'This page opens the Private tab with XMR to sell and SOL to buy. SOL is paid to a Solana address. The route is an exchange kyc.rip rates no-KYC and no-logs.',
      'There is no account and no identity check. Send the XMR deposit the form shows. This page does not publish a rate.'
    ],
    faqs: [
      {
        question: 'Which SOL do I receive?',
        answer: 'Native SOL on Solana, at a Solana address you control. It is not an ERC-20 token.'
      },
      {
        question: 'Can I paste a Bitcoin address for the payout?',
        answer: 'No. SOL arrives on Solana. A Bitcoin address will not receive it.'
      },
      {
        question: 'Is this the standard swap tab?',
        answer: 'No. The form opens on the Private tab, which is a separate route from the native-protocol swaps.'
      }
    ],
    related: ['sol-to-xmr', 'xmr-to-btc', 'xmr-to-eth', 'sol-to-btc'],
    blurb: 'Private-tab route: Monero in, native SOL out.'
  },
  {
    slug: 'xmr-to-ltc',
    sell: xmr,
    buy: ltc,
    mode: 'private',
    title: 'Swap XMR to LTC',
    description:
      'Swap Monero for native Litecoin on the Private tab. No account and no KYC. The form opens with XMR and LTC selected on a no-KYC, no-log route.',
    intro: [
      'This page opens the Private tab with Monero to sell and litecoin to buy. Litecoin is paid to a Litecoin address, often starting with ltc1, L, or M. The route is rated no-KYC and no-logs.',
      'You keep the wallet that sends the XMR and the address that receives the LTC. There is no sign-up. The quote lives on the form, not on this page.'
    ],
    faqs: [
      {
        question: 'What address receives the litecoin?',
        answer: 'A Litecoin address you control. A Monero address or a Bitcoin address will not receive that payout.'
      },
      {
        question: 'How is the XMR sent?',
        answer: 'To the Monero deposit the form shows. No wallet on this site signs a Monero transaction. The deposit screen is the swap.'
      },
      {
        question: 'Do I have to pass an identity check?',
        answer: 'No. This site has no account and no KYC. The Private tab only uses routes rated no-KYC and no-logs.'
      }
    ],
    related: ['ltc-to-xmr', 'xmr-to-btc', 'ltc-to-btc', 'btc-to-ltc'],
    blurb: 'Private-tab route: Monero in, native litecoin out.'
  },
  {
    slug: 'btc-to-eth',
    sell: btc,
    buy: eth,
    title: 'Swap BTC to ETH',
    description:
      'Swap native Bitcoin for native Ether on Leprechaun Swap. No account, no KYC, and you keep the wallet. The form opens with BTC and ETH already selected.',
    intro: [
      'Bitcoin and ether are the native coins of two separate networks. A bitcoin address starts with bc1, 1, or 3. An Ethereum address starts with 0x. One cannot be pasted in where the other belongs, and neither coin is a wrapped stand-in for the other.',
      'A BTC to ETH swap on Leprechaun Swap sells bitcoin and pays ether to an Ethereum address you choose. You do not open an account or pass an identity check. Connect a wallet and sign the send yourself, or copy the deposit details into a wallet you already control. The form is where the current output for your amount is shown. This page does not publish a rate.'
    ],
    faqs: [
      {
        question: 'Which bitcoin does this swap accept?',
        answer:
          'Native bitcoin on the Bitcoin network. A token on another chain that tracks the bitcoin price is a different asset, and sending it here will not start this swap.'
      },
      {
        question: 'Where does the ether arrive?',
        answer:
          'At the Ethereum address you enter on the form. It should start with 0x, and it should be an address you control. This site cannot redirect a payout after it is sent.'
      },
      {
        question: 'Do I need an account to swap BTC for ETH?',
        answer:
          'No. There is no sign-up and no identity check. The site does not ask for a seed phrase or a private key. You use a wallet you already control.'
      }
    ],
    related: ['eth-to-btc', 'btc-to-xmr', 'btc-to-ltc', 'btc-to-sol'],
    blurb: 'Native bitcoin in, native ether out, paid to an Ethereum address.'
  },
  {
    slug: 'eth-to-btc',
    sell: eth,
    buy: btc,
    title: 'Swap ETH to BTC',
    description:
      'Swap native Ether for native Bitcoin on Leprechaun Swap. No account and no KYC. Open the form with ETH and BTC already selected and read the quote there.',
    intro: [
      'Selling ether for bitcoin runs the route in the other direction. You send ether from an Ethereum address, and the bitcoin is paid to a Bitcoin address. Those addresses are not interchangeable: ether uses a 0x address, and bitcoin uses a bc1, 1, or 3 address.',
      'Leprechaun Swap does not take custody and does not ask you to create an account. Sign the Ethereum transaction in your own wallet, or send the deposit from a wallet you already use. If the bitcoin address belongs to an exchange, that exchange decides whether it credits the deposit. An address you control avoids that extra step. The live output is on the swap form, not on this page.'
    ],
    faqs: [
      {
        question: 'Can I receive the bitcoin at an exchange address?',
        answer:
          'The payout goes to the address you enter. If that address is held by an exchange, crediting it is up to the exchange. An address you control is the straightforward choice.'
      },
      {
        question: 'What do I send, exactly?',
        answer:
          'Native ether, the coin that pays for transactions on Ethereum. Do not send an ERC-20 token in its place. The amount and the deposit details come from the quote on the form.'
      },
      {
        question: 'Is there a sign-up or an identity check?',
        answer:
          'No. You swap from a wallet you control. Nobody operating this site will ask for a seed phrase, a private key, or a wallet backup.'
      }
    ],
    related: ['btc-to-eth', 'eth-to-xmr', 'btc-to-ltc', 'sol-to-btc'],
    blurb: 'Ether in from Ethereum, bitcoin out to a Bitcoin address you choose.'
  },
  {
    slug: 'btc-to-sol',
    sell: btc,
    buy: sol,
    title: 'Swap BTC to SOL',
    description:
      'Swap native Bitcoin for native SOL on Leprechaun Swap. No account, no KYC, your own wallet. The form opens with BTC and SOL selected.',
    intro: [
      'SOL is the native coin of Solana, a different network from Bitcoin. A Solana address is a long base58 string, not a bc1 address and not a 0x address. Sending bitcoin to a Solana address, or SOL to a Bitcoin address, does not complete a swap by itself.',
      'On this page the route is one way: you sell bitcoin and receive SOL. Leprechaun Swap shows the quote, including the output for the amount you type, on the swap form. You can connect a wallet and sign, or send the deposit from any wallet you control. There is no account to open and no identity check.'
    ],
    faqs: [
      {
        question: 'Which SOL do I receive?',
        answer:
          'Native SOL on Solana. It is not an IOU on Bitcoin and not an ERC-20 token. Check that the destination is a Solana address you control before you send.'
      },
      {
        question: 'Can I start from a bitcoin wallet I already have?',
        answer:
          'Yes. You can connect a wallet that supports Bitcoin, or skip the connection and send the quoted deposit from a wallet you already use. The site does not hold your keys.'
      },
      {
        question: 'Where is the current output shown?',
        answer:
          'On the swap form, for the amount you enter. This page explains the pair. It does not lock a rate, a fee, or a settlement time.'
      }
    ],
    related: ['sol-to-btc', 'btc-to-eth', 'sol-to-usdc', 'btc-to-ltc'],
    blurb: 'Bitcoin sold, native SOL paid to a Solana address.'
  },
  {
    slug: 'sol-to-btc',
    sell: sol,
    buy: btc,
    title: 'Swap SOL to BTC',
    description:
      'Swap native SOL for native Bitcoin on Leprechaun Swap. No account and no KYC. Open the form with SOL and BTC already selected.',
    intro: [
      'This route starts on Solana and finishes on Bitcoin. You send native SOL from a Solana address, and the bitcoin is paid to a Bitcoin address that starts with bc1, 1, or 3. The two chains do not share an address format, so the destination has to be a bitcoin address.',
      'You keep the wallet. Connect one that can sign on Solana, or send the deposit yourself from a wallet you already use. Leprechaun Swap does not ask for an account or an identity document. Read the quote on the form before you send anything. Nothing on this page is a live price.'
    ],
    faqs: [
      {
        question: 'Do I send wrapped bitcoin, or SOL itself?',
        answer:
          'You send native SOL. The bitcoin you receive is native bitcoin on the Bitcoin network, not a token that represents bitcoin on Solana.'
      },
      {
        question: 'What should the receiving address look like?',
        answer:
          'A Bitcoin address, typically starting with bc1, 1, or 3. A Solana address will not receive the bitcoin. Use an address you control and double-check it.'
      },
      {
        question: 'Can I do this without connecting a wallet?',
        answer:
          'Yes. The form can show a deposit you send from any wallet you control. You can also connect a wallet and sign the transaction yourself. Either way, you do not create an account here.'
      }
    ],
    related: ['btc-to-sol', 'sol-to-usdc', 'eth-to-btc', 'btc-to-eth'],
    blurb: 'Native SOL in, native bitcoin out to a bc1, 1, or 3 address.'
  },
  {
    slug: 'btc-to-usdc',
    sell: btc,
    buy: usdc,
    title: 'Swap BTC to USDC',
    description:
      'Swap native Bitcoin for USDC on Ethereum with Leprechaun Swap. No account, no KYC, your own wallet. The form opens with BTC and Ethereum USDC selected.',
    intro: [
      'The USDC in this pair is the token on Ethereum, not USDC on another network. You sell native bitcoin. The USDC is paid to an Ethereum address, the kind that starts with 0x. USDC on a different chain is a different asset, and this link does not select it.',
      'Leprechaun Swap is an interface, not an account. You sign with your own wallet or send the deposit from one you already use. There is no identity check. The form quotes the output for the amount you enter. This page does not state a price for USDC or a fee for the route.'
    ],
    faqs: [
      {
        question: 'Is this USDC on Ethereum?',
        answer:
          'Yes. The button opens the form with Ethereum USDC selected. USDC issued on another chain is not the asset this page describes. The payout address is an Ethereum address.'
      },
      {
        question: 'Does this page promise a dollar value?',
        answer:
          'No. USDC is designed to track the US dollar, but this page does not quote a price, a spread, or a redemption. The swap form shows the output for your amount when you request a quote.'
      },
      {
        question: 'What bitcoin do I send?',
        answer:
          'Native bitcoin from a Bitcoin address you control. Do not send an Ethereum token that is labeled BTC. The deposit details on the form are the ones that match the quote.'
      }
    ],
    related: ['eth-to-usdc', 'usdc-to-eth', 'btc-to-usdt', 'btc-to-eth'],
    blurb: 'Native bitcoin swapped for USDC on Ethereum, paid to a 0x address.'
  },
  {
    slug: 'eth-to-usdc',
    sell: eth,
    buy: usdc,
    title: 'Swap ETH to USDC',
    description:
      'Swap native Ether for USDC on Ethereum with Leprechaun Swap. No account and no KYC. The form opens with ETH and Ethereum USDC selected.',
    intro: [
      'Both assets in this pair live on Ethereum, and they are still different assets. Ether is the native coin. USDC is a separate token. The address you receive at is an Ethereum address, and the ether you send comes from an Ethereum address. The form is what distinguishes the token from the coin.',
      'You do not open an account to swap ETH for USDC here. Connect a wallet and sign, or use the deposit details with a wallet you already control. No identity check is required. The current output is on the quote, which updates when you enter an amount. This page leaves that number on the form.'
    ],
    faqs: [
      {
        question: 'Am I swapping ether for USDC on the same network?',
        answer:
          'Yes. You send native ether and receive the Ethereum USDC token. Both sides use Ethereum addresses. The form selects that USDC token, not a similarly named token on another chain.'
      },
      {
        question: 'Will any 0x address work as the destination?',
        answer:
          'The payout goes to the Ethereum address you enter. Use one you control and that can hold USDC. This site cannot pull a token back from the wrong address.'
      },
      {
        question: 'Do I have to register?',
        answer:
          'No. There is no account and no identity check. You keep the keys to the wallet that sends the ether and to the address that receives the USDC.'
      }
    ],
    related: ['btc-to-usdc', 'eth-to-usdt', 'usdc-to-eth', 'btc-to-eth'],
    blurb: 'Native ether swapped for the USDC token on Ethereum.'
  },
  {
    slug: 'usdc-to-eth',
    sell: usdc,
    buy: eth,
    title: 'Swap USDC to ETH',
    description:
      'Swap USDC on Ethereum for native Ether on Leprechaun Swap. No account, no KYC, your own wallet. The form opens with Ethereum USDC and ETH selected.',
    intro: [
      'This is the reverse of an ether-to-USDC swap. You send the USDC token on Ethereum and receive native ether. Both use Ethereum addresses, but the thing you send is the token, not ether itself. Sending ether when the quote asks for USDC will not match the deposit.',
      'Leprechaun Swap does not custody the funds and does not ask you to sign up. A connected wallet signs the token transfer locally. You can also send the deposit from a wallet you already use. The quote on the form is the place to read the output. This page does not publish one.'
    ],
    faqs: [
      {
        question: 'Which USDC token does the form expect?',
        answer:
          'USDC on Ethereum, the token this link preselects. USDC on another chain is a different asset. The wallet that sends it needs to be able to transfer that Ethereum token.'
      },
      {
        question: 'What arrives, ether or another token?',
        answer:
          'Native ether. It arrives at the Ethereum address you enter. Check the address before you confirm, because a payout cannot be recalled from this site.'
      },
      {
        question: 'Is a KYC check part of the swap?',
        answer:
          'No. There is no account and no identity check. You use your own wallet, and the site does not ask for a seed phrase.'
      }
    ],
    related: ['eth-to-usdc', 'btc-to-usdc', 'eth-to-btc', 'btc-to-eth'],
    blurb: 'Ethereum USDC in, native ether out to an Ethereum address.'
  },
  {
    slug: 'btc-to-usdt',
    sell: btc,
    buy: usdt,
    title: 'Swap BTC to USDT',
    description:
      'Swap native Bitcoin for USDT on Ethereum with Leprechaun Swap. No account and no KYC. The form opens with BTC and Ethereum USDT selected.',
    intro: [
      'USDT on this page is the token on Ethereum. It is not the Tron token and not USDT on any other chain. You sell native bitcoin, and the USDT is paid to an Ethereum address that starts with 0x. If you wanted a different USDT, this link is the wrong one.',
      'The swap still needs no account and no identity check. You sign from a wallet you control, or you send the quoted deposit from one. Leprechaun Swap shows the output on the form after you enter an amount. This page describes the pair and does not quote a dollar price for USDT.'
    ],
    faqs: [
      {
        question: 'Is this Tron USDT?',
        answer:
          'No. This page selects USDT on Ethereum. Tron USDT is a different token with a different address format. The destination here is an Ethereum address.'
      },
      {
        question: 'What do I send from my bitcoin wallet?',
        answer:
          'Native bitcoin, in the amount the quote asks for, to the deposit the form shows. Do not reuse an old deposit. The form is the source for the current details.'
      },
      {
        question: 'Do I give this site my keys?',
        answer:
          'No. A connected wallet signs on your device. A deposit is sent from a wallet you already control. The site does not ask for a seed phrase or a private key.'
      }
    ],
    related: ['btc-to-usdc', 'eth-to-usdt', 'btc-to-eth', 'eth-to-btc'],
    blurb: 'Native bitcoin swapped for USDT on Ethereum, not the Tron token.'
  },
  {
    slug: 'eth-to-usdt',
    sell: eth,
    buy: usdt,
    title: 'Swap ETH to USDT',
    description:
      'Swap native Ether for USDT on Ethereum with Leprechaun Swap. No account, no KYC, your own wallet. The form opens with ETH and Ethereum USDT selected.',
    intro: [
      'Ether and Ethereum USDT share a network and still are not the same asset. You send the native coin and receive the USDT token. Both the source and the destination are Ethereum addresses. The form is what marks the payout as USDT rather than as ether.',
      'There is nothing to register. Connect a wallet and approve the send, or pay the deposit from a wallet you already use. No identity document is required. Whatever the route currently returns is on the quote you request from the form. This page does not repeat that number, because it would be stale the moment it was written down.'
    ],
    faqs: [
      {
        question: 'Which USDT is preselected?',
        answer:
          'USDT on Ethereum. The button does not select USDT on Tron or on another network. The address that receives it starts with 0x.'
      },
      {
        question: 'Can I swap without making an account?',
        answer:
          'Yes. Leprechaun Swap has no sign-up and no identity check. You use a wallet you control, and you can send the deposit without connecting if you prefer.'
      },
      {
        question: 'Where do I see the output?',
        answer:
          'On the swap form, after you enter how much ether you want to swap. This page only describes the pair. It does not show a rate.'
      }
    ],
    related: ['btc-to-usdt', 'eth-to-usdc', 'usdc-to-eth', 'eth-to-btc'],
    blurb: 'Native ether swapped for the USDT token on Ethereum.'
  },
  {
    slug: 'btc-to-ltc',
    sell: btc,
    buy: ltc,
    title: 'Swap BTC to LTC',
    description:
      'Swap native Bitcoin for native Litecoin on Leprechaun Swap. No account and no KYC. The form opens with BTC and LTC already selected.',
    intro: [
      'Litecoin is its own chain, with its own coin. A Litecoin address often starts with ltc1, L, or M. It is not a Bitcoin address, even though the two networks look similar in a wallet. Sending bitcoin straight to a Litecoin address is not this swap.',
      'The swap sells bitcoin and pays litecoin to the Litecoin address you enter. You do it from a wallet you control, with no account and no identity check. The form collects the destination and shows the quote for your amount. This page does not publish a rate or a delivery time.'
    ],
    faqs: [
      {
        question: 'Are bitcoin and litecoin the same kind of coin on one chain?',
        answer:
          'No. They are native coins of two different networks. This swap takes bitcoin and pays litecoin. The receiving address has to be a Litecoin address.'
      },
      {
        question: 'What does a Litecoin address look like?',
        answer:
          'It commonly starts with ltc1, L, or M. A bc1 address is a Bitcoin address and will not receive the litecoin. Check the prefix before you confirm.'
      },
      {
        question: 'Do I need to verify my identity?',
        answer:
          'No. There is no KYC check and no account. You sign with your own wallet or send the deposit from one you already use.'
      }
    ],
    related: ['ltc-to-btc', 'btc-to-xmr', 'btc-to-bch', 'btc-to-eth'],
    blurb: 'Native bitcoin in, native litecoin out to an ltc1, L, or M address.'
  },
  {
    slug: 'ltc-to-btc',
    sell: ltc,
    buy: btc,
    title: 'Swap LTC to BTC',
    description:
      'Swap native Litecoin for native Bitcoin on Leprechaun Swap. No account, no KYC, your own wallet. The form opens with LTC and BTC selected.',
    intro: [
      'This route starts with litecoin and ends with bitcoin. You send native LTC from a Litecoin address, and the bitcoin is paid to a Bitcoin address. Keep the prefixes straight: litecoin often uses ltc1, L, or M, and bitcoin uses bc1, 1, or 3.',
      'Leprechaun Swap does not hold the coins and does not ask you to register. Connect a wallet that can send litecoin, or copy the deposit into a wallet you already use. The quote you see after entering an amount is the current output. It lives on the form, not in the text of this page.'
    ],
    faqs: [
      {
        question: 'Which litecoin do I send?',
        answer:
          'Native litecoin on the Litecoin network. A token that uses the LTC ticker on another chain is not this asset. The deposit details on the form are specific to the quote.'
      },
      {
        question: 'Where is the bitcoin sent?',
        answer:
          'To the Bitcoin address you type in. Use an address you control, starting with bc1, 1, or 3. A Litecoin address cannot receive that payout.'
      },
      {
        question: 'Can I swap without connecting?',
        answer:
          'Yes. You can send the deposit from any wallet you control. Connecting a wallet is optional and only signs the transaction on your device. There is still no account to create.'
      }
    ],
    related: ['btc-to-ltc', 'ltc-to-xmr', 'btc-to-eth', 'eth-to-btc'],
    blurb: 'Native litecoin swapped for native bitcoin.'
  },
  {
    slug: 'ltc-to-eth',
    sell: ltc,
    buy: eth,
    title: 'Swap LTC to ETH',
    description:
      'Swap native Litecoin for native Ether on Leprechaun Swap. No account and no KYC. The form opens with LTC and ETH already selected.',
    intro: [
      'Litecoin and ether have nothing in common as addresses. Litecoin addresses usually start with ltc1, L, or M. Ether is paid to an Ethereum address that starts with 0x. This swap is how litecoin on its own chain becomes ether on Ethereum, rather than a token that merely uses one of those names.',
      'You stay in control of the wallet. There is no Leprechaun Swap account and no identity check. Sign the litecoin send yourself, or pay the deposit the form shows. Read the quote there before you commit. This page will not tell you how much ether a given amount of litecoin returns.'
    ],
    faqs: [
      {
        question: 'Is the ether native, or a token on Litecoin?',
        answer:
          'Native ether on Ethereum. You do not receive an LTC-chain token. The destination you enter should be an Ethereum address you control.'
      },
      {
        question: 'What if I paste a Bitcoin address by mistake?',
        answer:
          'The payout would not be a bitcoin payout, and a Bitcoin address is the wrong destination for ether. Use a 0x address. Check it before you send the litecoin.'
      },
      {
        question: 'Is there an account to open first?',
        answer:
          'No. You can connect a wallet or send from one you already have. The site does not ask for a seed phrase, and it does not run an identity check.'
      }
    ],
    related: ['btc-to-ltc', 'ltc-to-btc', 'btc-to-eth', 'eth-to-btc'],
    blurb: 'Native litecoin in, native ether out to an Ethereum address.'
  },
  {
    slug: 'btc-to-doge',
    sell: btc,
    buy: doge,
    title: 'Swap BTC to DOGE',
    description:
      'Swap native Bitcoin for native Dogecoin on Leprechaun Swap. No account, no KYC, your own wallet. The form opens with BTC and DOGE selected.',
    intro: [
      'Dogecoin is a separate network with its own coin. Dogecoin addresses commonly start with D. They are not Bitcoin addresses, and dogecoin is not a balance inside a bitcoin wallet unless that wallet happens to support both chains. This swap sells bitcoin and pays dogecoin on the Dogecoin network.',
      'You do not create an account or pass a KYC check. Use your own wallet to sign, or send the deposit from a wallet you already control. The amount of DOGE the route currently offers is on the swap form once you enter how much bitcoin you want to sell. This page does not print that figure.'
    ],
    faqs: [
      {
        question: 'Which dogecoin do I receive?',
        answer:
          'Native DOGE on the Dogecoin network, at a Dogecoin address. A token on another chain that uses the DOGE ticker is not what this link selects.'
      },
      {
        question: 'What does the receiving address look like?',
        answer:
          'A Dogecoin address, which commonly starts with D. Do not paste a bc1 or 0x address and expect dogecoin to arrive there. Use an address you control.'
      },
      {
        question: 'Where do I read the quote?',
        answer:
          'On the swap form, for the bitcoin amount you type. This page describes how the pair works. It does not state a price, a fee, or how long the swap will take.'
      }
    ],
    related: ['btc-to-ltc', 'btc-to-bch', 'doge-to-ltc', 'btc-to-eth'],
    blurb: 'Native bitcoin swapped for native dogecoin on its own chain.'
  },
  {
    slug: 'doge-to-ltc',
    sell: doge,
    buy: ltc,
    title: 'Swap DOGE to LTC',
    description:
      'Swap native Dogecoin for native Litecoin on Leprechaun Swap. No account and no KYC. The form opens with DOGE and LTC already selected.',
    intro: [
      'Dogecoin and litecoin are easy to mix up in a list of coins and hard to mix up as addresses. Dogecoin addresses commonly start with D. Litecoin addresses commonly start with ltc1, L, or M. This swap sends native DOGE and pays native LTC. It does not turn one address into the other.',
      'Leprechaun Swap lets you do that without an account or an identity check. Connect a wallet that holds the dogecoin, or send the deposit the form quotes from a wallet you already use. You keep the keys. The form, not this page, shows the output for the amount you enter.'
    ],
    faqs: [
      {
        question: 'Do I send dogecoin or a token called DOGE?',
        answer:
          'Native dogecoin on the Dogecoin network. The form selects that coin. A token with the same ticker on Ethereum or another chain is a different asset.'
      },
      {
        question: 'Where does the litecoin go?',
        answer:
          'To the Litecoin address you enter. Check the prefix, usually ltc1, L, or M, and make sure you control the address. A Dogecoin address will not receive the litecoin.'
      },
      {
        question: 'Is a wallet connection required?',
        answer:
          'No. Connecting lets a wallet sign the send. You can also pay the deposit manually from any wallet you control. Neither path creates an account.'
      }
    ],
    related: ['btc-to-doge', 'btc-to-ltc', 'ltc-to-btc', 'ltc-to-eth'],
    blurb: 'Native dogecoin in, native litecoin out.'
  },
  {
    slug: 'btc-to-bch',
    sell: btc,
    buy: bch,
    title: 'Swap BTC to BCH',
    description:
      'Swap native Bitcoin for native Bitcoin Cash on Leprechaun Swap. No account, no KYC, your own wallet. The form opens with BTC and BCH selected.',
    intro: [
      'Bitcoin and Bitcoin Cash are different coins on different chains, despite the shared history of the name. Bitcoin Cash addresses often use the bitcoincash: prefix or start with q. A bc1 address is not a Bitcoin Cash address. Sending one coin to an address of the other is not a swap.',
      'This page is the BTC to BCH direction: native bitcoin in, native Bitcoin Cash out. You use your own wallet, with no account and no identity check. Open the form to see the quote for your amount. The text here stays away from numbers that would go stale.'
    ],
    faqs: [
      {
        question: 'Is Bitcoin Cash the same as Bitcoin?',
        answer:
          'No. BCH is the native coin of the Bitcoin Cash network. This swap sells BTC and pays BCH. They are not two names for one balance.'
      },
      {
        question: 'What should the BCH address look like?',
        answer:
          'A Bitcoin Cash address, often starting with bitcoincash: or q. Do not reuse a bc1 address. Confirm it is an address you control before you send the bitcoin.'
      },
      {
        question: 'Will the form ask me to create a login?',
        answer:
          'No. There is no account and no KYC check. You sign locally or send the deposit from a wallet you already control.'
      }
    ],
    related: ['bch-to-eth', 'btc-to-ltc', 'btc-to-doge', 'btc-to-eth'],
    blurb: 'Native bitcoin swapped for native Bitcoin Cash.'
  },
  {
    slug: 'bch-to-eth',
    sell: bch,
    buy: eth,
    title: 'Swap BCH to ETH',
    description:
      'Swap native Bitcoin Cash for native Ether on Leprechaun Swap. No account and no KYC. The form opens with BCH and ETH already selected.',
    intro: [
      'Bitcoin Cash stays on its own network until you swap it. This route pays native ether to an Ethereum address. A Bitcoin Cash address, often bitcoincash: or q, cannot stand in for the 0x address that receives the ether, and ether cannot be sent back onto a Bitcoin Cash address by pasting it into a wallet.',
      'You do not register with Leprechaun Swap. Connect a wallet that can send Bitcoin Cash, or use the deposit details with a wallet you already have. There is no identity check and no request for a seed phrase. Enter an amount on the form to see the current output. This page does not carry a rate.'
    ],
    faqs: [
      {
        question: 'Which coin do I send?',
        answer:
          'Native Bitcoin Cash, not bitcoin. The form selects BCH. Sending BTC to a BCH deposit, or the other way around, is a different transaction from the one the quote describes.'
      },
      {
        question: 'Where does the ether arrive?',
        answer:
          'At the Ethereum address you provide. It starts with 0x. Use an address you control. The site cannot recover ether sent to an address you do not have the keys for.'
      },
      {
        question: 'Can I review the quote before sending?',
        answer:
          'Yes. The swap form shows the output for the amount you enter before you confirm. Come back to that quote if you leave and return, and do not reuse an expired deposit.'
      }
    ],
    related: ['btc-to-bch', 'btc-to-eth', 'eth-to-btc', 'ltc-to-eth'],
    blurb: 'Native Bitcoin Cash in, native ether out to a 0x address.'
  },
  {
    slug: 'btc-to-rune',
    sell: btc,
    buy: rune,
    title: 'Swap BTC to RUNE',
    description:
      'Swap native Bitcoin for RUNE on Leprechaun Swap. No account, no KYC, your own wallet. The form opens with BTC and RUNE already selected.',
    intro: [
      'RUNE is the asset on the common side of the pools this interface routes through. It is not bitcoin, and a RUNE address starts with thor1. A Bitcoin address cannot receive it. This swap sells native bitcoin and pays RUNE to a thor1 address you choose.',
      'You keep your own wallet. There is no account to open and no identity check to pass. Connect a wallet and sign the bitcoin send, or pay the deposit from a wallet you already use. The form shows the current output once you enter an amount. This page does not state a RUNE price.'
    ],
    faqs: [
      {
        question: 'What is the RUNE address supposed to look like?',
        answer:
          'It starts with thor1. A bc1, 0x, or exchange deposit address for a different coin will not receive RUNE. Use a thor1 address you control.'
      },
      {
        question: 'Am I sending bitcoin or a token?',
        answer:
          'Native bitcoin. The form selects BTC on one side and RUNE on the other. The deposit details belong to the quote you just requested, not to an older one.'
      },
      {
        question: 'Do I need an account?',
        answer:
          'No. There is no sign-up and no KYC. The site does not ask for a seed phrase or a private key. You sign, or you send, from a wallet you control.'
      }
    ],
    related: ['rune-to-btc', 'btc-to-eth', 'btc-to-usdc', 'eth-to-btc'],
    blurb: 'Native bitcoin swapped for RUNE, paid to a thor1 address.'
  },
  {
    slug: 'rune-to-btc',
    sell: rune,
    buy: btc,
    title: 'Swap RUNE to BTC',
    description:
      'Swap RUNE for native Bitcoin on Leprechaun Swap. No account and no KYC. The form opens with RUNE and BTC already selected.',
    intro: [
      'This route sells RUNE and buys bitcoin. RUNE leaves a thor1 address. Bitcoin arrives at a Bitcoin address that starts with bc1, 1, or 3. The two addresses belong to different networks, so the destination has to be the bitcoin one.',
      'Leprechaun Swap does not custody either asset and does not ask you to create an account. Sign with a wallet that holds the RUNE, or send the quoted deposit yourself. There is no identity check. The quote on the form is the current output for the amount you type. It is not repeated here.'
    ],
    faqs: [
      {
        question: 'Where do I send the RUNE from?',
        answer:
          'From a wallet you control that can send RUNE from a thor1 address. You can connect that wallet or send the deposit manually. The site never asks for the seed phrase.'
      },
      {
        question: 'What arrives, and where?',
        answer:
          'Native bitcoin, at the Bitcoin address you enter. Check the prefix before you confirm. A thor1 address will not receive the bitcoin.'
      },
      {
        question: 'Is the output fixed on this page?',
        answer:
          'No. Open the swap form and enter an amount to see the quote. This page only explains the pair and gives you a form that already has RUNE and BTC selected.'
      }
    ],
    related: ['btc-to-rune', 'btc-to-eth', 'eth-to-btc', 'btc-to-ltc'],
    blurb: 'RUNE in from a thor1 address, native bitcoin out.'
  },
  {
    slug: 'sol-to-usdc',
    sell: sol,
    buy: usdc,
    title: 'Swap SOL to USDC',
    description:
      'Swap native SOL for USDC on Ethereum with Leprechaun Swap. No account, no KYC, your own wallet. The form opens with SOL and Ethereum USDC selected.',
    intro: [
      'SOL starts on Solana. The USDC in this pair is the Ethereum token, so the payout is an Ethereum address starting with 0x, not a Solana address. Native SOL and Ethereum USDC are different assets on different networks. A Solana address will not receive this USDC.',
      'You swap without an account and without an identity check. Connect a wallet that can send SOL, or send the deposit from a wallet you already control. The keys stay with you. Enter the amount on the form to see what the route currently returns. This page does not quote a price for SOL or for USDC.'
    ],
    faqs: [
      {
        question: 'Is the USDC on Solana or on Ethereum?',
        answer:
          'On Ethereum. This link selects that token. USDC on Solana is a different asset and is not what the button preselects. The destination is a 0x address.'
      },
      {
        question: 'What do I send?',
        answer:
          'Native SOL from a Solana address you control, in the amount the quote specifies. Do not send a different token and expect the same payout.'
      },
      {
        question: 'Do I have to connect a wallet?',
        answer:
          'No. Connecting is one way to sign. You can also send the deposit yourself. Neither one creates an account or runs a KYC check.'
      }
    ],
    related: ['btc-to-sol', 'sol-to-btc', 'btc-to-usdc', 'eth-to-usdc'],
    blurb: 'Native SOL in, USDC on Ethereum out to a 0x address.'
  }
]

const bySlug = new Map(PAIR_PAGES.map(page => [page.slug, page]))

export function pairMode(page: PairPage): PairMode {
  return page.mode === 'private' ? 'private' : 'standard'
}

export function pairBySlug(slug: string): PairPage | undefined {
  if (!pairRouteBySlug(slug)) return undefined
  return bySlug.get(slug)
}

export function pairFromPathname(pathname: string): PairPage | undefined {
  const route = pairRouteFromPathname(pathname)
  return route ? pairBySlug(route.slug) : undefined
}

export function swapHref(page: PairPage): string {
  const path = `/sell-${page.sell.slug}-buy-${page.buy.slug}`
  return pairMode(page) === 'private' ? `${path}?private=true` : path
}

export function pairPath(page: PairPage): string {
  return `/swap/${page.slug}`
}

export function pairMarkdown(page: PairPage, baseUrl: string): string {
  const url = `${baseUrl}${pairPath(page)}`
  const related = page.related
    .map(slug => bySlug.get(slug))
    .filter((item): item is PairPage => !!item)
    .map(item => `- [${item.title}](${baseUrl}${pairPath(item)})`)
    .join('\n')

  return `# ${page.title}

${page.description}

${page.intro.join('\n\n')}

The swap form on this page opens with ${page.sell.ticker} and ${page.buy.ticker} already selected${pairMode(page) === 'private' ? ', on the Private tab' : ''}.

The form shows the quote for the amount you enter. This page does not publish a rate, a fee, or a settlement time.

## Questions

${page.faqs.map(faq => `### ${faq.question}\n\n${faq.answer}`).join('\n\n')}

## Related pairs

${related}

- All pairs: ${baseUrl}/swap
- Swap form: ${baseUrl}/
- This page: ${url}
`
}
