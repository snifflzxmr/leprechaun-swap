import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { BazaarShell } from '@/components/bazaar/shell'
import { bazaarLayoutMetadata } from '@/lib/bazaar/metadata'

export const metadata = bazaarLayoutMetadata()

export default function BazaarLayout({ children }: { children: React.ReactNode }) {
  return (
    <main lang="en" className="bg-body min-h-screen">
      <Header />
      <BazaarShell>{children}</BazaarShell>
      <Footer />
    </main>
  )
}
