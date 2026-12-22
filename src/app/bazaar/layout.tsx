import type { Metadata } from 'next'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { BazaarShell } from '@/components/bazaar/shell'
import { AppConfig } from '@/config'

export const metadata: Metadata = {
  title: 'Leprechaun Bazaar',
  description: 'Non-custodial Monero marketplace on Leprechaun Swap. Pay the seller directly with XMRPay.',
  alternates: { canonical: `${AppConfig.baseUrl}/bazaar` }
}

export default function BazaarLayout({ children }: { children: React.ReactNode }) {
  return (
    <main lang="en" className="bg-body min-h-screen">
      <Header />
      <BazaarShell>{children}</BazaarShell>
      <Footer />
    </main>
  )
}
