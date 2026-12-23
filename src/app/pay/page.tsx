import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { PayPanel } from '@/components/pay/pay-panel'
import { AppConfig } from '@/config'
import { buildPageMetadata } from '@/lib/page-metadata'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pay')
  const title = t('metaTitle')
  const description = t('metaDescription')
  const canonical = `${AppConfig.baseUrl}/pay`
  const metadata = buildPageMetadata({ title, description })
  return {
    ...metadata,
    alternates: { canonical },
    openGraph: { ...metadata.openGraph, url: canonical }
  }
}

export default async function PayPage() {
  const t = await getTranslations('pay')
  return (
    <main className="bg-body min-h-screen">
      <noscript>
        <div role="status" className="border-b border-[var(--gold-edge)] bg-[var(--lawrence)] px-4 py-3 text-center text-sm text-[var(--leah)]">
          <p>{t('noscript')}</p>
          <p className="mt-1">
            <a className="font-semibold text-[var(--eyebrow)] underline underline-offset-2" href="/nojs/pay">
              {t('noJs')}
            </a>
          </p>
        </div>
      </noscript>
      <Header />
      <div className="mx-auto w-full max-w-2xl px-4 py-8 pb-28">
        <h1 className="text-txt-high-contrast text-3xl font-bold">{t('title')}</h1>
        <p className="text-txt-med-contrast mt-3 text-sm leading-relaxed">{t('intro')}</p>
        <p className="mt-2 text-sm">
          <a className="text-green-contrast underline underline-offset-2" href="/nojs/pay">
            {t('noJs')}
          </a>
        </p>
        <aside className="bg-modal mt-6 space-y-3 rounded-2xl border border-[var(--gold-edge)] p-4 text-sm leading-relaxed">
          <p>
            <strong className="text-txt-high-contrast">{t('safeTitle')}</strong> {t('safeBody')}
          </p>
          <p className="text-txt-med-contrast">{t('localBody')}</p>
        </aside>
        <PayPanel />
      </div>
      <Footer />
    </main>
  )
}
