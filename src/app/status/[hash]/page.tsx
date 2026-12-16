import type { Metadata } from 'next'
import { StatusResult } from '@/components/status/status-result'
import { AppConfig } from '@/config'
import { buildPageMetadata } from '@/lib/page-metadata'
import { lookupSwapStatus, parseNetwork } from '@/lib/swap-status'

export const dynamic = 'force-dynamic'

type StatusHashPageProps = {
  params: Promise<{ hash: string }>
  searchParams: Promise<{ network?: string; secret?: string }>
}

export async function generateMetadata({ params }: StatusHashPageProps): Promise<Metadata> {
  const { hash } = await params
  const decoded = decodeURIComponent(hash)
  const title = 'Swap status'
  const description = 'See whether a swap is pending, confirming, completed, refunded, or failed.'
  const canonical = `${AppConfig.baseUrl}/status/${encodeURIComponent(decoded)}`
  const metadata = buildPageMetadata({ title, description })
  return {
    ...metadata,
    alternates: { canonical },
    robots: { index: false, follow: true },
    openGraph: { ...metadata.openGraph, url: canonical }
  }
}

export default async function StatusHashPage({ params, searchParams }: StatusHashPageProps) {
  const { hash } = await params
  const query = await searchParams
  const lookup = await lookupSwapStatus(decodeURIComponent(hash), parseNetwork(query.network), query.secret)
  return <StatusResult lookup={lookup} />
}
