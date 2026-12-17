import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Footer } from '@/components/footer/footer'
import { GenericButton } from '@/components/generic-button'
import { Header } from '@/components/header/header'
import { NonceScript } from '@/components/nonce-script'
import { AppConfig } from '@/config'
import { GUIDES, guideBySlug, guidePath, type GuidePage } from '@/lib/guides'
import { jsonForInlineScript } from '@/lib/json-script'
import { buildPageMetadata } from '@/lib/page-metadata'

type GuideRouteProps = { params: Promise<{ slug: string }> }

export function generateStaticParams() {
  return GUIDES.map(page => ({ slug: page.slug }))
}

export const dynamicParams = false

export async function generateMetadata({ params }: GuideRouteProps): Promise<Metadata> {
  const { slug } = await params
  const page = guideBySlug(slug)
  if (!page) return {}
  const canonical = `${AppConfig.baseUrl}${guidePath(page)}`
  const metadata = buildPageMetadata({ title: page.title, description: page.description })
  return {
    ...metadata,
    alternates: { canonical },
    openGraph: { ...metadata.openGraph, url: canonical }
  }
}

function faqJsonLd(page: GuidePage) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${AppConfig.baseUrl}${guidePath(page)}#faq`,
    url: `${AppConfig.baseUrl}${guidePath(page)}`,
    isPartOf: { '@id': `${AppConfig.baseUrl}/#website` },
    mainEntity: page.faqs.map(faq => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer }
    }))
  }
}

function ActionLink({ href, label }: { href: string; label: string }) {
  const external = href.startsWith('http')
  if (external) {
    return (
      <a href={href} className="text-txt-high-contrast text-sm underline underline-offset-2" rel="noopener noreferrer" target="_blank">
        {label}
      </a>
    )
  }
  return (
    <GenericButton asChild colorType="3" size="medium">
      <Link href={href}>{label}</Link>
    </GenericButton>
  )
}

export default async function GuideArticlePage({ params }: GuideRouteProps) {
  const { slug } = await params
  const page = guideBySlug(slug)
  if (!page) notFound()

  const related = page.related.map(item => guideBySlug(item)).filter((item): item is GuidePage => !!item)
  const formActions = page.actions.filter(action => !action.href.startsWith('http'))
  const textActions = page.actions.filter(action => action.href.startsWith('http'))

  return (
    <main lang="en" className="bg-body min-h-screen">
      <NonceScript type="application/ld+json" html={jsonForInlineScript(faqJsonLd(page))} />
      <Header />
      <article className="mx-auto w-full max-w-3xl px-4 py-8 pb-28">
        <p className="text-txt-label-small text-xs">
          <Link className="underline" href="/guides">
            All guides
          </Link>
        </p>
        <h1 className="text-txt-high-contrast mt-3 text-3xl font-bold">{page.title}</h1>
        <p className="bg-modal text-txt-med-contrast mt-5 rounded-2xl border border-menu-gold px-4 py-3 text-sm leading-relaxed">{page.notice}</p>
        <div className="text-txt-med-contrast mt-6 space-y-4 text-sm leading-relaxed">
          {page.intro.map(paragraph => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        {page.sections.map(section => (
          <section key={section.heading} className="mt-10">
            <h2 className="text-txt-high-contrast text-xl font-semibold">{section.heading}</h2>
            <div className="text-txt-med-contrast mt-3 space-y-4 text-sm leading-relaxed">
              {section.paragraphs.map(paragraph => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}
        <div className="mt-8 flex flex-col items-start gap-3">
          {formActions.map(action => (
            <ActionLink key={action.href} href={action.href} label={action.label} />
          ))}
          {textActions.map(action => (
            <ActionLink key={action.href} href={action.href} label={action.label} />
          ))}
          <p className="text-txt-label-small text-xs leading-relaxed">
            The form shows the quote for the amount you enter. This page does not publish a rate, a fee, or a settlement time.
          </p>
        </div>
        <section className="mt-10" aria-labelledby="guide-faq">
          <h2 id="guide-faq" className="text-txt-high-contrast text-xl font-semibold">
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
        <section className="mt-10" aria-labelledby="related-guides">
          <h2 id="related-guides" className="text-txt-high-contrast text-xl font-semibold">
            Related
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {related.map(item => (
              <li key={item.slug}>
                <Link href={guidePath(item)} className="bg-modal hover:border-menu-gold block rounded-2xl border px-4 py-3 text-sm transition-colors">
                  <span className="text-txt-high-contrast font-semibold">{item.title}</span>
                  <span className="text-txt-med-contrast mt-1 block">{item.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </article>
      <Footer />
    </main>
  )
}
