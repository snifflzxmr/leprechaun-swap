import type { Metadata } from 'next'
import Link from 'next/link'
import { Footer } from '@/components/footer/footer'
import { GlobalDialog } from '@/components/global-dialog'
import { Header } from '@/components/header/header'
import { AppConfig } from '@/config'
import { FaqList } from '@/components/home/faq-list'
import { faqEntries, faqJsonLd } from '@/lib/faq'
import { NonceScript } from '@/components/nonce-script'
import { jsonForInlineScript } from '@/lib/json-script'

export const metadata: Metadata = {
  title: 'FAQ',
  description: 'How a swap works, fees, timing, refunds, and wallets on Leprechaun Swap. No account. No KYC. Your keys.',
  alternates: { canonical: `${AppConfig.baseUrl}/faq` },
  openGraph: {
    title: 'FAQ — Leprechaun Swap',
    description: 'How a swap works, fees, timing, refunds, and wallets. No account. No KYC. Your keys.',
    url: `${AppConfig.baseUrl}/faq`,
    siteName: AppConfig.appName,
    type: 'website'
  }
}

export default function FaqPage() {
  return (
    <main lang="en" className="bg-body min-h-screen">
      <NonceScript type="application/ld+json" html={jsonForInlineScript(faqJsonLd())} />
      <Header />
      <article className="mx-auto w-full max-w-2xl px-4 py-10 pb-28 text-center">
        <h1 className="text-txt-high-contrast text-3xl font-bold">FAQ</h1>
        <p className="text-txt-med-contrast mt-3 text-sm">
          <Link className="underline" href="/">
            Back to the swap
          </Link>
        </p>
        <div className="mt-8">
          <FaqList entries={faqEntries} />
        </div>
      </article>
      <GlobalDialog />
      <Footer />
    </main>
  )
}
