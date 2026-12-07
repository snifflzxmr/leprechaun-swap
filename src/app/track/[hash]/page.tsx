import type { Metadata } from 'next'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { LiveTracker } from '@/components/track/live-tracker'
import { AppConfig } from '@/config'

type Props = { params: Promise<{ hash: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { hash } = await params
  const decoded = decodeURIComponent(hash)
  return {
    title: 'Swap progress',
    description: 'Live THORChain swap stages for one inbound transaction.',
    alternates: { canonical: `${AppConfig.baseUrl}/track/${encodeURIComponent(decoded)}` },
    robots: { index: false, follow: true }
  }
}

export default async function TrackHashPage({ params }: Props) {
  const { hash } = await params
  return (
    <main className="bg-body min-h-screen">
      <Header />
      <div className="mx-auto w-full max-w-2xl px-4 py-8 pb-28">
        <h1 className="text-txt-high-contrast text-3xl font-bold">Swap progress</h1>
        <div className="mt-6">
          <LiveTracker hash={decodeURIComponent(hash)} />
        </div>
      </div>
      <Footer />
    </main>
  )
}
