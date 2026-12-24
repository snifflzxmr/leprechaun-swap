import type { Metadata } from 'next'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { CoinPicker } from '@/components/signals/coin-picker'
import { getSignalBoard } from '@/lib/signals/board'
import { signalFeedPaths } from '@/lib/signals/rss'
import { AppConfig } from '@/config'

export const runtime = 'nodejs'

const title = 'All signals'
const description = 'Educational buy, sell, or hold readings for the coins on this page. Not financial advice. Leprechaun Swap cannot swap XMR. ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap.'

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: `${AppConfig.baseUrl}/signals/all`,
    types: {
      'application/rss+xml': `${AppConfig.baseUrl}${signalFeedPaths('all').rss}`,
      'application/atom+xml': `${AppConfig.baseUrl}${signalFeedPaths('all').atom}`
    }
  },
  openGraph: {
    title: 'All signals — educational, not advice',
    description,
    url: `${AppConfig.baseUrl}/signals/all`,
    siteName: AppConfig.appName,
    type: 'website',
    images: [{ url: `${AppConfig.baseUrl}/og-image.png`, width: 1200, height: 630, alt: 'Leprechaun Swap', type: 'image/png' }]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'All signals — educational, not advice',
    description,
    images: [`${AppConfig.baseUrl}/og-image.png`]
  }
}

export default async function AllSignalsPage() {
  const rows = await getSignalBoard()
  return (
    <main className="bg-body min-h-screen">
      <Header />
      <div className="mx-auto w-full max-w-5xl px-4 py-8 pb-28">
        <p className="text-xs font-medium tracking-[0.16em] text-[var(--eyebrow)] uppercase">Educational</p>
        <h1 className="text-txt-high-contrast mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">All signals</h1>
        <p className="text-txt-med-contrast mt-3 max-w-3xl text-sm leading-relaxed sm:text-base">
          The current swing reading for each coin, in USD, at the normal setting. Confidence is the counted 2019–2024 hit rate where that fit exists, and an agreement gauge where it does not. ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap.
        </p>
        <aside className="mt-4 rounded-2xl border border-[var(--gold-edge)] bg-[color-mix(in_oklab,var(--eyebrow)_10%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--leah)]">
          <strong>Educational only.</strong> This is not financial advice, not a recommendation to buy or sell, and not a promise that a price will rise or fall. This page does not place an order. Leprechaun Swap cannot swap XMR. ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap.
        </aside>
        <CoinPicker current="all" />
        <div className="mt-6 overflow-x-auto rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)]">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="text-txt-med-contrast text-xs">
              <tr>
                <th className="px-4 py-3 font-medium">Coin</th>
                <th className="px-4 py-3 font-medium">Call</th>
                <th className="px-4 py-3 font-medium">Score</th>
                <th className="px-4 py-3 font-medium">Confidence</th>
                <th className="px-4 py-3 font-medium">Price</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.id} className="border-t border-[var(--hairline)]">
                  <td className="px-4 py-3">
                    <a className="font-semibold text-[var(--eyebrow)] underline underline-offset-2" href={row.href}>
                      {row.name}
                    </a>
                    <span className="text-txt-med-contrast"> · {row.ticker}</span>
                    {row.hitRate ? null : <span className="text-txt-med-contrast block text-xs">Agreement gauge</span>}
                  </td>
                  <td className="px-4 py-3 font-semibold">{row.signal}</td>
                  <td className="px-4 py-3">{row.score}</td>
                  <td className="px-4 py-3">{row.confidence}</td>
                  <td className="px-4 py-3">
                    {row.price}
                    {row.error ? <span className="text-txt-med-contrast block text-xs">{row.error}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm">
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/nojs/signals/all">
            No-JavaScript snapshot
          </a>
          <span className="text-txt-med-contrast"> · </span>
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/signals/all.md">
            Markdown
          </a>
          <span className="text-txt-med-contrast"> · </span>
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href={signalFeedPaths('all').rss}>
            RSS
          </a>
          <span className="text-txt-med-contrast"> · </span>
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href={signalFeedPaths('all').atom}>
            Atom
          </a>
        </p>
      </div>
      <Footer />
    </main>
  )
}
