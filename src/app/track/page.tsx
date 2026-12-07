import type { Metadata } from 'next'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { LiveTracker } from '@/components/track/live-tracker'
import { AppConfig } from '@/config'

export const metadata: Metadata = {
  title: 'Track a swap',
  description: 'Paste a THORChain inbound hash and follow every stage. The link is the record. Nothing is stored.',
  alternates: { canonical: `${AppConfig.baseUrl}/track` }
}

export default function TrackPage() {
  return (
    <main className="bg-body min-h-screen">
      <Header />
      <div className="mx-auto w-full max-w-2xl px-4 py-8 pb-28">
        <h1 className="text-txt-high-contrast text-3xl font-bold">Track a swap</h1>
        <p className="text-txt-med-contrast mt-3 text-sm leading-relaxed">
          Paste the inbound transaction hash. This page polls THORChain for observation, confirmations, the swap, the outbound, and any refund. The URL is the share. Nothing is written down.
        </p>
        <div className="mt-6">
          <LiveTracker />
        </div>
      </div>
      <Footer />
    </main>
  )
}
