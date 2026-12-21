import type { Metadata } from 'next'
import { Suspense } from 'react'
import { headers } from 'next/headers'
import { getTranslations } from 'next-intl/server'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { LaunchLive } from '@/components/monero/launch-live'
import { NonceScript } from '@/components/nonce-script'
import { AppConfig } from '@/config'
import { jsonForInlineScript } from '@/lib/json-script'
import {
  launchCardPath,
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
  const { canonical } = await originsFromHeaders()
  // The live headline stays on the page. Metadata must not wait on THORNode,
  // or the HTML response pays that read before the first byte.
  const stamp = requested ?? 'unavailable'
  const page = launchShareUrl(canonical, requested ?? '')
  const image = launchCardPath(canonical, stamp, 'forest')
  const title = 'Monero'
  const description = 'Live THORChain status for native Monero on Leprechaun Swap. No launch date is promised.'
  const alt = 'Monero status on Leprechaun Swap.'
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

async function MoneroLiveStatus() {
  const [report, origins, trademark] = await Promise.all([
    loadMoneroLaunch(),
    originsFromHeaders(),
    getTranslations('footer').then(t => t('moneroNote'))
  ])
  const canonicalShare = launchShareUrl(origins.canonical, report.stamp)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: report.headline,
    url: canonicalShare,
    description: report.lede,
    isPartOf: { '@id': `${AppConfig.baseUrl}/#website` }
  }
  return (
    <>
      <NonceScript type="application/ld+json" html={jsonForInlineScript(jsonLd)} />
      <LaunchLive initial={report} shareOrigin={origins.browsing} canonicalOrigin={origins.canonical} trademark={trademark} />
    </>
  )
}

export default function MoneroPage() {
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
      <div className="mx-auto w-full max-w-3xl px-4 py-8 pb-28">
        <Suspense fallback={<p className="text-txt-med-contrast text-sm">Reading live THORNode status…</p>}>
          <MoneroLiveStatus />
        </Suspense>
      </div>
      <Footer />
    </main>
  )
}
