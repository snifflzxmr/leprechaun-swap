import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Footer } from '@/components/footer/footer'
import { GenericButton } from '@/components/generic-button'
import { GlobalDialog } from '@/components/global-dialog'
import { Header } from '@/components/header/header'
import { AppConfig } from '@/config'
import { buildPageMetadata } from '@/lib/page-metadata'
import { NonceScript } from '@/components/nonce-script'
import { jsonForInlineScript } from '@/lib/json-script'
import { PAIR_PAGES, pairBySlug, pairPath, swapHref, type PairPage } from '@/lib/pair-pages'

type PairRouteProps = { params: Promise<{ pair: string }> }

export function generateStaticParams() {
  return PAIR_PAGES.map(page => ({ pair: page.slug }))
}

export const dynamicParams = false

export async function generateMetadata({ params }: PairRouteProps): Promise<Metadata> {
  const { pair } = await params
  const page = pairBySlug(pair)
  if (!page) return {}
  const canonical = `${AppConfig.baseUrl}${pairPath(page)}`
  const metadata = buildPageMetadata({ title: page.title, description: page.description })
  return {
    ...metadata,
    alternates: { canonical },
    openGraph: { ...metadata.openGraph, url: canonical }
  }
}

function faqJsonLd(page: PairPage) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${AppConfig.baseUrl}${pairPath(page)}#faq`,
    url: `${AppConfig.baseUrl}${pairPath(page)}`,
    isPartOf: { '@id': `${AppConfig.baseUrl}/#website` },
    mainEntity: page.faqs.map(faq => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer }
    }))
  }
}

export default async function PairLandingPage({ params }: PairRouteProps) {
  const { pair } = await params
  const page = pairBySlug(pair)
  if (!page) notFound()

  const related = page.related.map(slug => pairBySlug(slug)).filter((item): item is PairPage => !!item)

  return (
    <main lang="en" className="bg-body min-h-screen">
      <NonceScript type="application/ld+json" html={jsonForInlineScript(faqJsonLd(page))} />
      <Header />
      <article className="mx-auto w-full max-w-3xl px-4 py-8 pb-28">
        <p className="text-txt-label-small text-xs">
          <Link className="underline" href="/swap">
            All pairs
          </Link>
        </p>
        <h1 className="text-txt-high-contrast mt-3 text-3xl font-bold">{page.title}</h1>
        <div className="mt-5 flex items-center gap-3">
          <span className="bg-modal text-txt-high-contrast rounded-2xl border border-menu-gold px-4 py-3 text-lg font-semibold">{page.sell.ticker}</span>
          <span aria-hidden="true" className="text-menu-gold text-xl">
            →
          </span>
          <span className="bg-modal text-txt-high-contrast rounded-2xl border px-4 py-3 text-lg font-semibold">{page.buy.ticker}</span>
        </div>
        <div className="text-txt-med-contrast mt-6 space-y-4 text-sm leading-relaxed">
          {page.intro.map(paragraph => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <div className="mt-6 flex flex-col items-start gap-3">
          <GenericButton asChild colorType="3" size="medium">
            <Link href={swapHref(page)}>
              Swap {page.sell.ticker} to {page.buy.ticker}
            </Link>
          </GenericButton>
          <p className="text-txt-label-small text-xs leading-relaxed">
            The form shows the quote for the amount you enter. This page does not publish a rate, a fee, or a settlement time.
          </p>
        </div>

        <section className="mt-10" aria-labelledby="pair-faq">
          <h2 id="pair-faq" className="text-txt-high-contrast text-xl font-semibold">
            Questions
          </h2>
          <div className="mt-4 space-y-6">
            {page.faqs.map(faq => (
              <section key={faq.question}>
                <h3 className="text-txt-high-contrast text-base font-semibold">{faq.question}</h3>
                <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">{faq.answer}</p>
              </section>
            ))}
          </div>
        </section>

        <section className="mt-10" aria-labelledby="related-pairs">
          <h2 id="related-pairs" className="text-txt-high-contrast text-xl font-semibold">
            Related pairs
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {related.map(item => (
              <li key={item.slug}>
                <Link href={pairPath(item)} className="bg-modal hover:border-menu-gold block rounded-2xl border px-4 py-3 text-sm transition-colors">
                  <span className="text-txt-high-contrast font-semibold">
                    {item.sell.ticker} to {item.buy.ticker}
                  </span>
                  <span className="text-txt-med-contrast mt-1 block">{item.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </article>
      <GlobalDialog />
      <Footer />
    </main>
  )
}
