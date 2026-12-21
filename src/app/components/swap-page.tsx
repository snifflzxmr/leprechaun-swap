import { Suspense } from 'react'
import { getTranslations } from 'next-intl/server'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { CoinMarquee } from '@/components/home/coin-marquee'
import { GroveLight } from '@/components/home/grove-light'
import { HomePitch, NetworkStat } from '@/components/home/home-pitch'
import { Swap } from '@/components/swap/swap'
import { TelegramSupportButton } from '@/components/telegram-support-button'

export async function SwapPage() {
  const t = await getTranslations('home')

  return (
    <main className="home min-h-screen">
      <noscript>
        <div role="status" className="border-b border-[var(--gold-edge)] bg-[var(--lawrence)] px-4 py-3 text-center text-sm text-[var(--leah)]">
          <p>JavaScript is turned off, so the swap on this page cannot run.</p>
          <p className="mt-1">
            <a className="font-semibold text-[var(--eyebrow)] underline underline-offset-2" href="/nojs">
              Swap without JavaScript
            </a>
          </p>
        </div>
      </noscript>
      <Header />
      <div className="stage">
        <GroveLight />
        <div className="stage-copy">
          <section className="hero mx-auto flex w-full max-w-[860px] flex-col items-center px-4 pt-10 pb-1 text-center md:pt-20">
            <div className="monero-mark" aria-hidden="true" />
            <p className="eyebrow">{t('heroEyebrow')}</p>
            <h1 className="hero-title text-txt-high-contrast mt-5 text-[clamp(2.35rem,8vw,5.5rem)] leading-[0.9] font-medium tracking-[-0.045em]">
              {t('heroLead')} <span className="text-gold-emerald whitespace-nowrap">{t('heroAccent')}</span> {t('heroTail')}
            </h1>
            <p className="hero-sub mt-5 max-w-lg text-base leading-relaxed text-[var(--ink-muted)] sm:text-lg">{t('heroSub')}</p>
          </section>
          <div className="support-inline">
            <TelegramSupportButton tone="inline" />
          </div>
          <Suspense>
            <Swap />
          </Suspense>
        </div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 pt-2 pb-4">
        <Suspense fallback={<div className="marquee py-2" aria-hidden="true" />}>
          <CoinMarquee />
        </Suspense>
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
      <Footer />
    </main>
  )
}
