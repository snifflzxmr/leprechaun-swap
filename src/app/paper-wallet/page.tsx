import type { Metadata } from 'next'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { PaperWalletStudio } from '@/components/paper-wallet/studio'
import { AppConfig } from '@/config'
import { buildPageMetadata } from '@/lib/page-metadata'

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: 'Monero paper wallet',
    description: 'Generate a real Monero mainnet paper wallet and design a printable bill in the browser. No account. Keys never leave this device.'
  }),
  alternates: { canonical: `${AppConfig.baseUrl}/paper-wallet` }
}

export default function PaperWalletPage() {
  return (
    <main className="bg-body min-h-screen">
      <Header />
      <div className="mx-auto w-full max-w-7xl px-4 py-6 pb-28">
        <p className="eyebrow">Bureau of Engraving studio</p>
        <h1 className="text-txt-high-contrast mt-2 text-3xl font-bold">Monero paper wallet & bill designer</h1>
        <p className="text-txt-med-contrast mt-3 max-w-3xl text-sm leading-relaxed">
          Create a standard mainnet Monero wallet in this browser, then mint a double-sided Treasury-style bill with the public deposit side on the
          front and the vault keys on the back. Generation, QR codes, and export stay on this device. Nothing is logged, stored, or sent.
        </p>
        <div className="mt-6">
          <PaperWalletStudio />
        </div>
      </div>
      <Footer />
    </main>
  )
}
