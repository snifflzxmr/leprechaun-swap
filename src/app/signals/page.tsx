import type { Metadata } from 'next'
import Image from 'next/image'
import { headers } from 'next/headers'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { SignalsDashboard } from '@/components/signals/signals-dashboard'
import { TipJar } from '@/components/signals/tip-jar'
import { NonceScript } from '@/components/nonce-script'
import { AppConfig } from '@/config'
import { jsonForInlineScript } from '@/lib/json-script'
import { cardOrigin, cardPath, loadCardModel } from '@/lib/signals/card'
import { safeShareStamp, sharePageUrl } from '@/lib/signals/share'

const title = 'XMR signals'
const description = 'An educational Monero reading from public prices. Not financial advice, and Leprechaun Swap cannot swap XMR.'

type Search = { c?: string | string[] }

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const params = await searchParams
  const requested = safeShareStamp(Array.isArray(params.c) ? params.c[0] : params.c)
  const origin = cardOrigin(await headers())
  const model = await loadCardModel({ currency: 'usd', timeframe: 'swing', risk: 'normal', theme: 'forest', preview: null })
  const stamp = requested ?? model.stamp
  const page = sharePageUrl(origin, stamp)
  const image = cardPath(origin, { currency: 'usd', timeframe: 'swing', risk: 'normal', theme: 'forest', preview: null }, stamp)
  const alt = model.signal === 'NONE' ? 'XMR signals. Educational, not financial advice.' : `XMR ${model.signal} signal. Educational, not financial advice.`
  return {
    title,
    description,
    alternates: { canonical: page },
    openGraph: {
      title: 'XMR signals — educational, not advice',
      description,
      url: page,
      siteName: AppConfig.appName,
      type: 'website',
      images: [{ url: image, width: 1200, height: 630, alt, type: 'image/png' }]
    },
    twitter: {
      card: 'summary_large_image',
      title: 'XMR signals — educational, not advice',
      description,
      images: [image]
    }
  }
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: 'XMR signals',
  url: `${AppConfig.baseUrl}/signals`,
  description,
  isPartOf: { '@id': `${AppConfig.baseUrl}/#website` }
}

export default function SignalsPage() {
  return (
    <main className="bg-body min-h-screen">
      <noscript>
        <div role="status" className="border-b border-[var(--gold-edge)] bg-[var(--lawrence)] px-4 py-3 text-center text-sm text-[var(--leah)]">
          <p>JavaScript is off, so the live controls cannot run.</p>
          <p className="mt-1">
            <a className="font-semibold text-[var(--eyebrow)] underline underline-offset-2" href="/nojs/signals">
              Open the no-JavaScript snapshot
            </a>
          </p>
        </div>
      </noscript>
      <Header />
      <div className="mx-auto w-full max-w-5xl px-4 py-8 pb-28">
        <NonceScript type="application/ld+json" html={jsonForInlineScript(jsonLd)} />
        <SignalsDashboard
          lead={
            <>
              <div className="flex items-center gap-3">
                <Image src="/monero-symbol.png" alt="" width={36} height={36} className="h-9 w-9" />
                <p className="text-xs font-medium tracking-[0.16em] text-[var(--eyebrow)] uppercase">Educational</p>
              </div>
              <h1 className="text-txt-high-contrast mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">XMR signals</h1>
              <p className="text-txt-med-contrast mt-3 max-w-3xl text-sm leading-relaxed sm:text-base">
                A buy, sell, or hold reading for Monero. It blends moving averages, momentum, RSI, MACD, volatility, drawdown, support and resistance, and volume. The points are shown, so the score can be checked. On daily swing and position, the confidence percent is the share of similar past calls that matched the later price in 2019 through 2024. It is not a promise, and a later window can disagree.
              </p>
              <aside className="mt-4 rounded-2xl border border-[var(--gold-edge)] bg-[color-mix(in_oklab,var(--eyebrow)_10%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--leah)]">
                <strong>Educational only.</strong> This is not financial advice, not a recommendation to buy or sell, and not a promise that a price will rise or fall. The planner is spot only. Leprechaun Swap cannot swap XMR.
              </aside>
              <p className="mt-3 text-sm">
                <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/signals/btc">
                  Bitcoin signals
                </a>
                <span className="text-txt-med-contrast"> · </span>
                <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/nojs/signals">
                  No-JavaScript snapshot
                </a>
                <span className="text-txt-med-contrast"> · </span>
                <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/time-machine">
                  Swap time machine
                </a>
                <span className="text-txt-med-contrast"> · </span>
                <a className="text-[var(--eyebrow)] underline underline-offset-2" href="#tip">
                  Buy me a Blunt
                </a>
                <span className="text-txt-med-contrast"> · </span>
                <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/signals.md">
                  Markdown
                </a>
              </p>
            </>
          }
        />
        <TipJar />
      </div>
      <Footer />
    </main>
  )
}
