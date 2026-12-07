import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { NetworkHealthPanel } from '@/components/status/network-health'
import { AppConfig } from '@/config'
import { buildPageMetadata } from '@/lib/page-metadata'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('status')
  const title = t('metaTitle')
  const description = t('metaDescription')
  const canonical = `${AppConfig.baseUrl}/status`
  const metadata = buildPageMetadata({ title, description })
  return {
    ...metadata,
    alternates: { canonical },
    openGraph: { ...metadata.openGraph, url: canonical }
  }
}

export default async function StatusPage() {
  const t = await getTranslations('status')
  return (
    <>
      <p className="text-txt-label-small mt-6 text-sm leading-relaxed">{t('emptyHint')}</p>
      <NetworkHealthPanel />
    </>
  )
}
