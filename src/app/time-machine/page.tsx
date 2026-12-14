import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { NonceScript } from '@/components/nonce-script'
import { TimeMachineView } from '@/components/time-machine/time-machine-view'
import { AppConfig } from '@/config'
import { jsonForInlineScript } from '@/lib/json-script'
import { browsingOrigin } from '@/lib/onion'
import { DISCLAIMER, safeTimeStamp, shareOrigin, timeSharePage, timeShareStamp } from '@/lib/time-machine/format'
import { failureMessage, loadComparison } from '@/lib/time-machine/load'
import { rawFromSearch } from '@/lib/time-machine/query'

const title = 'Swap time machine'
const description = 'See what a past swap would be worth today against holding the original asset. Hypothetical, fees ignored, not financial advice.'

type Search = Record<string, string | string[] | undefined>

async function originsFromHeaders(): Promise<{ canonical: string; browsing: string }> {
  const headerList = await headers()
  const host = headerList.get('x-forwarded-host') ?? headerList.get('host')
  const canonical = shareOrigin(host, headerList.get('x-forwarded-proto'))
  return { canonical, browsing: browsingOrigin(host, canonical) }
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const search = await searchParams
  const raw = rawFromSearch(search)
  const requestedStamp = safeTimeStamp(Array.isArray(search.v) ? search.v[0] : search.v)
  const { canonical: origin } = await originsFromHeaders()
  let pageTitle = title
  let pageDescription = description
  let image = `${AppConfig.baseUrl}/og-image.png`
  let url = `${origin}/time-machine`
  if (raw) {
    const query = new URLSearchParams({ amount: raw.amount, from: raw.from, to: raw.to, date: raw.date }).toString()
    image = `${origin}/time-machine/card?${query}`
    const loaded = await loadComparison(raw)
    if (loaded.ok) {
      pageTitle = `${loaded.from.ticker} to ${loaded.to.ticker} since ${loaded.result.date}`
      pageDescription = `${loaded.sentence} ${DISCLAIMER}`
      const stamp =
        requestedStamp ??
        timeShareStamp({
          date: loaded.result.date,
          differencePct: loaded.result.differencePct,
          swapUsd: loaded.result.swapUsd,
          holdUsd: loaded.result.holdUsd
        })
      url = timeSharePage(origin, query, stamp)
    } else {
      pageDescription = `${failureMessage(loaded.failure)} ${DISCLAIMER}`
      url = requestedStamp ? timeSharePage(origin, query, requestedStamp) : `${origin}/time-machine?${query}`
    }
  }
  return {
    title: pageTitle,
    description: pageDescription,
    alternates: { canonical: url },
    openGraph: {
      title: pageTitle,
      description: pageDescription,
      url,
      siteName: AppConfig.appName,
      type: 'website',
      images: [{ url: image, width: 1200, height: 630, alt: pageTitle }]
    },
    twitter: {
      card: 'summary_large_image',
      title: pageTitle,
      description: pageDescription,
      images: [image]
    }
  }
}

export default async function TimeMachinePage({ searchParams }: { searchParams: Promise<Search> }) {
  const raw = rawFromSearch(await searchParams)
  const loaded = raw ? await loadComparison(raw) : null
  const { canonical, browsing } = await originsFromHeaders()
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    url: `${AppConfig.baseUrl}/time-machine`,
    description,
    isPartOf: { '@id': `${AppConfig.baseUrl}/#website` }
  }

  return (
    <main className="bg-body min-h-screen">
      <Header />
      <div className="mx-auto w-full max-w-5xl px-4 py-8 pb-28">
        <NonceScript type="application/ld+json" html={jsonForInlineScript(jsonLd)} />
        <p className="text-xs font-medium tracking-[0.16em] text-[var(--eyebrow)] uppercase">Hypothetical</p>
        <h1 className="text-txt-high-contrast mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Swap time machine</h1>
        <p className="text-txt-med-contrast mt-3 max-w-3xl text-sm leading-relaxed sm:text-base">
          Pick a dollar amount, two assets, and a past date. The page shows what swapping would be worth against simply holding the first asset. XMR is included. Fees and slippage are left out of the math.
        </p>
        <aside className="mt-4 rounded-2xl border border-[var(--gold-edge)] bg-[color-mix(in_oklab,var(--eyebrow)_10%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--leah)]">
          <strong>Not financial advice.</strong> {DISCLAIMER} Leprechaun Swap cannot swap XMR. A “try this swap” link appears only for pairs this site can open today.
        </aside>
        <p className="mt-3 text-sm">
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/nojs/time-machine">
            No-JavaScript version
          </a>
          <span className="text-txt-med-contrast"> · </span>
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/signals">
            XMR signals
          </a>
          <span className="text-txt-med-contrast"> · </span>
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/time-machine.md">
            Markdown
          </a>
        </p>
        <TimeMachineView origin={canonical} linkOrigin={browsing} raw={raw} loaded={loaded} />
      </div>
      <Footer />
    </main>
  )
}
