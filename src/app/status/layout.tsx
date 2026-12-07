import { Suspense } from 'react'
import { getTranslations } from 'next-intl/server'
import { Footer } from '@/components/footer/footer'
import { GlobalDialog } from '@/components/global-dialog'
import { Header } from '@/components/header/header'
import { StatusLookupForm } from '@/components/status/status-lookup-form'

export default async function StatusLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations('status')

  return (
    <main lang="en" className="bg-body min-h-screen">
      <Header />
      <div className="mx-auto w-full max-w-2xl px-4 py-8 pb-28">
        <h1 className="text-txt-high-contrast text-3xl font-bold">{t('title')}</h1>
        <p className="text-txt-med-contrast mt-3 text-sm leading-relaxed">{t('intro')}</p>
        <p className="mt-2 text-sm">
          <a className="text-green-contrast underline underline-offset-2" href="/nojs/status">
            {t('noJs')}
          </a>
        </p>
        <Suspense>
          <StatusLookupForm />
        </Suspense>
        {children}
      </div>
      <GlobalDialog />
      <Footer />
    </main>
  )
}
