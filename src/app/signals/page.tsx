import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { SignalsScreen, signalMetadata, stampFrom } from '@/components/signals/signals-screen'
import { parseSignalAsset } from '@/lib/signals/asset'

type Search = { c?: string | string[]; asset?: string | string[] }

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const params = await searchParams
  const raw = Array.isArray(params.asset) ? params.asset[0] : params.asset
  const asset = raw ? parseSignalAsset(raw) : 'xmr'
  return signalMetadata(asset ?? 'xmr', stampFrom(params), await headers())
}

export default async function SignalsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams
  const raw = Array.isArray(params.asset) ? params.asset[0] : params.asset
  if (raw && !parseSignalAsset(raw)) notFound()
  return <SignalsScreen asset={raw ? parseSignalAsset(raw) ?? 'xmr' : 'xmr'} />
}
