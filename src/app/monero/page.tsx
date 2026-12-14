import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { getTranslations } from 'next-intl/server'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { LaunchTracker } from '@/components/monero/launch-tracker'
import { NonceScript } from '@/components/nonce-script'
import { AppConfig } from '@/config'
import { jsonForInlineScript } from '@/lib/json-script'
import {
  launchCardPath,
  launchIntentUrl,
  launchShareText,
  launchShareUrl,
  loadMoneroLaunch,
  moneroOrigin,
  safeLaunchStamp
} from '@/lib/monero-launch'
import { browsingOrigin } from '@/lib/onion'

export const dynamic = 'force-dynamic'

type Search = { s?: string | string[] }

async function originsFromHeaders(): Promise<{ canonical: string; browsing: string }> {
  const headerList = await headers()
  const host = headerList.get('x-forwarded-host') ?? headerList.get('host')
  const canonical = moneroOrigin(host, headerList.get('x-forwarded-proto'))
  return { canonical, browsing: browsingOrigin(host, canonical) }
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const params = await searchParams
  const requested = safeLaunchStamp(Array.isArray(params.s) ? params.s[0] : params.s)
  const [{ canonical }, report] = await Promise.all([originsFromHeaders(), loadMoneroLaunch()])
  const stamp = requested ?? report.stamp
  const page = launchShareUrl(canonical, stamp)
  const image = launchCardPath(canonical, stamp, 'forest')
  const title = report.headline
  const description = report.lede
  const alt = report.live ? 'Monero swaps are live on Leprechaun Swap.' : report.ok ? 'Monero is not live yet. No launch date.' : 'Monero status unavailable. No launch date.'
  return {
    title,
    description,
    alternates: { canonical: page },
    openGraph: {
      title,
      description,
      url: page,
      siteName: AppConfig.appName,
      type: 'website',
      images: [{ url: image, width: 1200, height: 630, alt, type: 'image/png' }]
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image]
    }
  }
}

export default async function MoneroPage() {
  const [report, origins, trademark] = await Promise.all([
    loadMoneroLaunch(),
    originsFromHeaders(),
    getTranslations('footer').then(t => t('moneroNote'))
  ])
  const shareUrl = launchShareUrl(origins.browsing, report.stamp)
  const canonicalShare = launchShareUrl(origins.canonical, report.stamp)
  const intentUrl = launchIntentUrl(launchShareText(report, canonicalShare))
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: report.headline,
    url: canonicalShare,
    description: report.lede,
    isPartOf: { '@id': `${AppConfig.baseUrl}/#website` }
  }
  return (
    <main className="bg-body min-h-screen">
      <noscript>
        <div role="status" className="border-b border-[var(--gold-edge)] bg-[var(--lawrence)] px-4 py-3 text-center text-sm text-[var(--leah)]">
          <p>JavaScript is off. This status is still on the page.</p>
          <p className="mt-1">
            <a className="font-semibold text-[var(--eyebrow)] underline underline-offset-2" href="/nojs/monero">
              Open the no-JavaScript page
            </a>
          </p>
        </div>
      </noscript>
      <Header />
      <div className="mx-auto w-full max-w-2xl px-4 py-8 pb-28">
        <NonceScript type="application/ld+json" html={jsonForInlineScript(jsonLd)} />
        <LaunchTracker report={report} shareUrl={shareUrl} intentUrl={intentUrl} trademark={trademark} />
      </div>
      <Footer />
    </main>
  )
}
