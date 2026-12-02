import Script from 'next/script'
import { Suspense } from 'react'
import { getTranslations } from 'next-intl/server'
import { Footer } from '@/components/footer/footer'
import { GlobalDialog } from '@/components/global-dialog'
import { Header } from '@/components/header/header'
import { CoinMarquee } from '@/components/home/coin-marquee'
import { HomePitch, NetworkStat } from '@/components/home/home-pitch'
import { Swap } from '@/components/swap/swap'
import { AppConfig } from '@/config'

export async function SwapPage() {
  const t = await getTranslations('home')

  return (
    <main className="home min-h-screen">
      <Header />
      <section className="mx-auto flex w-full max-w-[560px] flex-col items-center px-4 pt-6 pb-1 text-center md:pt-10">
        <p className="eyebrow">{t('heroEyebrow')}</p>
        <h1 className="text-txt-high-contrast mt-3 text-[clamp(32px,5vw,56px)] leading-[1.05] font-bold tracking-tight">
          {t('heroLead')} <span className="text-gold-emerald">{t('heroAccent')}</span> {t('heroTail')}
        </h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">{t('heroSub')}</p>
      </section>
      <Suspense>
        <Swap />
      </Suspense>
      <div className="mx-auto w-full max-w-6xl px-4 pt-2 pb-4">
        <CoinMarquee />
      </div>
      <HomePitch>
        <Suspense fallback={null}>
          <NetworkStat />
        </Suspense>
      </HomePitch>
      {/* Server-rendered for crawlers. Same prose that used to be visually hidden, now in the page. */}
      <section id="about" aria-labelledby="about-title" className="mx-auto w-full max-w-3xl scroll-mt-20 px-4 py-10 md:py-16">
        <p className="eyebrow">{t('aboutEyebrow')}</p>
        <h2 id="about-title" className="text-txt-high-contrast mt-2 text-2xl font-semibold">
          Leprechaun Swap — Native Cross-Chain Crypto Swaps
        </h2>
        <div className="mt-6 space-y-8 text-sm leading-relaxed text-[var(--ink-muted)]">
          <div>
            <h3 className="text-txt-high-contrast text-lg font-semibold">How native cross-chain swaps work</h3>
            <p className="mt-2">
              Leprechaun Swap is the official web interface for swapping native crypto assets across blockchains. Trade Bitcoin, Ethereum,
              stablecoins, and other layer-1 assets directly — no bridges, no wrapped tokens, no order books, and no user accounts. Swaps settle in
              native assets on their own chains.
            </p>
          </div>
          <div>
            <h3 className="text-txt-high-contrast text-lg font-semibold">Self-custody and transaction safety</h3>
            <p className="mt-2">
              Connect your own wallet and sign transactions locally, or use External Wallet Mode to swap with no wallet connection at all: send funds
              to a deposit address and receive the swapped asset at your destination address. Quotes show the expected output, fees, slippage, and
              estimated settlement time before you commit. The interface also supports streaming swaps and limit orders.
            </p>
          </div>
          <div>
            <h3 className="text-txt-high-contrast text-lg font-semibold">Developer and AI integrations</h3>
            <p className="mt-2">
              Developers and AI agents: see the{' '}
              <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/developers">
                Leprechaun Swap developer portal
              </a>{' '}
              for API documentation, the public MCP server with swap-quote, pool, and network tools, and{' '}
              <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/AGENTS.md">
                AGENTS.md
              </a>{' '}
              for agent guidance. Machine-readable discovery starts at{' '}
              <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/llms.txt">
                llms.txt
              </a>
              . The interface is open source at{' '}
              <a className="text-[var(--eyebrow)] underline underline-offset-2" href="https://github.com/snifflzxmr/leprechaun-swap">
                github.com/snifflzxmr/leprechaun-swap
              </a>
              , with repository-level AGENTS.md instructions for AI coding agents. Read{' '}
              <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/about">
                about Leprechaun Swap
              </a>{' '}
              or use the{' '}
              <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/contact">
                official contact and support channels
              </a>{' '}
              for help.
            </p>
          </div>
        </div>
      </section>
      <GlobalDialog />
      <Footer />
      {AppConfig.pixelEvent && (
        <Script id="twitter-events" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: `twq('event', '${AppConfig.pixelEvent}', {})` }} />
      )}
    </main>
  )
}
