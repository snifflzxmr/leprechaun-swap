import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { SignalsScreen, signalMetadata, stampFrom } from '@/components/signals/signals-screen'

type Search = { c?: string | string[] }

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const params = await searchParams
  return signalMetadata('btc', stampFrom(params), await headers())
}

export default function BitcoinSignalsPage() {
  return <SignalsScreen asset="btc" />
}
