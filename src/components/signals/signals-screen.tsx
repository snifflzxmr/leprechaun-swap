import type { Metadata } from 'next'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { CoinPicker } from '@/components/signals/coin-picker'
import { SignalsDashboard } from '@/components/signals/signals-dashboard'
import { TipJar } from '@/components/signals/tip-jar'
import { NonceScript } from '@/components/nonce-script'
import { AppConfig } from '@/config'
import { jsonForInlineScript } from '@/lib/json-script'
import { hasHitRate } from '@/lib/signals/calibration'
import { signalAsset, type SignalAssetId } from '@/lib/signals/asset'
import { signalFeedPaths } from '@/lib/signals/rss'
import { cardOrigin, cardPath, loadCardModel } from '@/lib/signals/card'
import { safeShareStamp, sharePageUrl } from '@/lib/signals/share'

type Search = { c?: string | string[]; asset?: string | string[] }

export function stampFrom(params: Search): string | null {
  const raw = Array.isArray(params.c) ? params.c[0] : params.c
  return safeShareStamp(raw)
}

export async function signalMetadata(assetId: SignalAssetId, requested: string | null, headerStore: { get(name: string): string | null }): Promise<Metadata> {
  const asset = signalAsset(assetId)
  const feeds = signalFeedPaths(assetId)
  const origin = cardOrigin(headerStore)
  const query = { currency: 'usd' as const, timeframe: 'swing' as const, risk: 'normal' as const, theme: 'forest' as const, preview: null }
  const live = assetId === 'xmr' || assetId === 'btc'
  const model = live ? await loadCardModel(query, assetId) : null
  const stamp = requested ?? model?.stamp ?? 'NONE-na-na'
  const page = live ? sharePageUrl(origin, stamp, assetId) : `${origin}${asset.pagePath}`
  const image = live ? cardPath(origin, query, stamp, assetId) : cardPath(origin, query, stamp, assetId)
  const alt = !model || model.signal === 'NONE' ? `${asset.pageTitle}. Educational, not financial advice.` : `${asset.ticker} ${model.signal} signal. Educational, not financial advice.`
  return {
    title: asset.pageTitle,
    description: asset.pageDescription,
    alternates: {
      canonical: page,
      types: {
        'application/rss+xml': `${origin}${feeds.rss}`,
        'application/atom+xml': `${origin}${feeds.atom}`
      }
    },
    openGraph: {
      title: asset.ogTitle,
      description: asset.pageDescription,
      url: page,
      siteName: AppConfig.appName,
      type: 'website',
      images: [{ url: image, width: 1200, height: 630, alt, type: 'image/png' }]
    },
    twitter: {
      card: 'summary_large_image',
      title: asset.ogTitle,
      description: asset.pageDescription,
      images: [image]
    }
  }
}

function leadCopy(assetId: SignalAssetId): ReactNode {
  const asset = signalAsset(assetId)
  const counted = hasHitRate(assetId)
  const confidence = counted
    ? 'On daily swing and position, the confidence percent is the share of similar past calls that matched the later price in 2019 through 2024. It is not a promise, and a later window can disagree.'
    : 'The confidence percent on this coin is an agreement gauge. There were not enough past calls in 2019 through 2024 to fit a hit rate. It is not a promise, and a later window can disagree.'
  const subject = assetId === 'base' ? 'Ether, the gas coin of Base' : asset.name
  return (
    <>
      <div className="flex items-center gap-3">
        {asset.logo.endsWith('.svg') ? (
          // Local SVG mark. next/image does not optimize every svg the same way.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={asset.logo} alt="" width={36} height={36} className="h-9 w-9 object-contain" />
        ) : (
          <Image src={asset.logo} alt="" width={36} height={36} className="h-9 w-9 object-contain" />
        )}
        <p className="text-xs font-medium tracking-[0.16em] text-[var(--eyebrow)] uppercase">Educational</p>
      </div>
      <h1 className="text-txt-high-contrast mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{asset.pageTitle}</h1>
      <p className="text-txt-med-contrast mt-3 max-w-3xl text-sm leading-relaxed sm:text-base">
        A buy, sell, or hold reading for {subject}. It blends moving averages, momentum, RSI, MACD, volatility, drawdown, support and resistance, and volume. The points are shown, so the score can be checked. {confidence}
      </p>
      <aside className="mt-4 rounded-2xl border border-[var(--gold-edge)] bg-[color-mix(in_oklab,var(--eyebrow)_10%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--leah)]">
        <strong>Educational only.</strong> This is not financial advice, not a recommendation to buy or sell, and not a promise that a price will rise or fall. The planner is spot only.{' '}
        {assetId === 'xmr' ? 'Leprechaun Swap cannot swap XMR.' : asset.shareCannot}
      </aside>
      <CoinPicker current={assetId} />
      <p className="mt-3 text-sm">
        <a className="text-[var(--eyebrow)] underline underline-offset-2" href={asset.nojsPath}>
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
        <a className="text-[var(--eyebrow)] underline underline-offset-2" href={`${asset.pagePath}.md`}>
          Markdown
        </a>
        <span className="text-txt-med-contrast"> · </span>
        <a className="text-[var(--eyebrow)] underline underline-offset-2" href={signalFeedPaths(assetId).rss}>
          RSS
        </a>
        <span className="text-txt-med-contrast"> · </span>
        <a className="text-[var(--eyebrow)] underline underline-offset-2" href={signalFeedPaths(assetId).atom}>
          Atom
        </a>
        {asset.swapHref ? (
          <>
            <span className="text-txt-med-contrast"> · </span>
            <a className="text-[var(--eyebrow)] underline underline-offset-2" href={asset.swapHref}>
              {asset.swapLabel ?? 'Swap'}
            </a>
          </>
        ) : null}
      </p>
    </>
  )
}

export function SignalsScreen({ asset }: { asset: SignalAssetId }) {
  const copy = signalAsset(asset)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: copy.pageTitle,
    url: `${AppConfig.baseUrl}${copy.pagePath}`,
    description: copy.pageDescription,
    isPartOf: { '@id': `${AppConfig.baseUrl}/#website` }
  }
  return (
    <main className="bg-body min-h-screen">
      <noscript>
        <div role="status" className="border-b border-[var(--gold-edge)] bg-[var(--lawrence)] px-4 py-3 text-center text-sm text-[var(--leah)]">
          <p>JavaScript is off, so the live controls cannot run.</p>
          <p className="mt-1">
            <a className="font-semibold text-[var(--eyebrow)] underline underline-offset-2" href={copy.nojsPath}>
              Open the no-JavaScript snapshot
            </a>
          </p>
        </div>
      </noscript>
      <Header />
      <div className="mx-auto w-full max-w-5xl px-4 py-8 pb-28">
        <NonceScript type="application/ld+json" html={jsonForInlineScript(jsonLd)} />
        <SignalsDashboard asset={asset} lead={leadCopy(asset)} />
        <TipJar />
      </div>
      <Footer />
    </main>
  )
}
