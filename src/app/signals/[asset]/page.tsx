import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { SignalsScreen, signalMetadata, stampFrom } from '@/components/signals/signals-screen'
import { parseSignalAsset } from '@/lib/signals/asset'

type Search = { c?: string | string[] }

export async function generateMetadata({ params, searchParams }: { params: Promise<{ asset: string }>; searchParams: Promise<Search> }): Promise<Metadata> {
  const { asset: raw } = await params
  const asset = parseSignalAsset(raw)
  if (!asset || asset === 'xmr' || asset === 'btc') return {}
  return signalMetadata(asset, stampFrom(await searchParams), await headers())
}

export default async function ListedSignalPage({ params }: { params: Promise<{ asset: string }> }) {
  const { asset: raw } = await params
  const asset = parseSignalAsset(raw)
  if (!asset || asset === 'xmr' || asset === 'btc') notFound()
  return <SignalsScreen asset={asset} />
}
