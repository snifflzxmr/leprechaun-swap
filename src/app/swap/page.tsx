import type { Metadata } from 'next'
import Link from 'next/link'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { AppConfig } from '@/config'
import { buildPageMetadata } from '@/lib/page-metadata'
import { PAIR_PAGES, pairPath } from '@/lib/pair-pages'

const title = 'Swap pairs'
const description =
  'Popular native swaps on Leprechaun Swap: Bitcoin, Ether, SOL, Litecoin, Dogecoin, Bitcoin Cash, RUNE, and USDC or USDT on Ethereum. No account. No KYC. Your wallet.'
const canonical = `${AppConfig.baseUrl}/swap`
const pairIndexMetadata = buildPageMetadata({ title, description })

export const metadata: Metadata = {
  ...pairIndexMetadata,
  alternates: { canonical },
  openGraph: { ...pairIndexMetadata.openGraph, url: canonical }
}

export default function SwapPairsPage() {
  return (
    <main lang="en" className="bg-body min-h-screen">
      <Header />
      <article className="mx-auto w-full max-w-3xl px-4 py-8 pb-28">
        <h1 className="text-txt-high-contrast text-3xl font-bold">Swap pairs</h1>
        <p className="text-txt-med-contrast mt-3 text-sm leading-relaxed">
          Each page below is one pair the swap form can open with the assets already selected. The coins are native on their own chains, except USDC
          and USDT, which are the Ethereum tokens. You do not create an account or pass an identity check. The quote for an amount lives on the form,
          not on these pages. XMR and ZANO are not in this list. They are Private-tab routes through exchanges kyc.rip rates no-KYC and no-logs, explained in
          the <Link className="underline" href="/guides">guides</Link>. They are not THORChain swaps.
        </p>
        <ul className="mt-8 space-y-3">
          {PAIR_PAGES.map(page => (
            <li key={page.slug}>
              <Link href={pairPath(page)} className="bg-modal hover:border-menu-gold block rounded-2xl border px-4 py-3 transition-colors">
                <span className="text-txt-high-contrast font-semibold">
                  {page.sell.ticker} to {page.buy.ticker}
                </span>
                <span className="text-txt-med-contrast mt-1 block text-sm">{page.blurb}</span>
              </Link>
            </li>
          ))}
        </ul>
      </article>
      <Footer />
    </main>
  )
}
