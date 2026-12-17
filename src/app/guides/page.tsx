import type { Metadata } from 'next'
import Link from 'next/link'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { AppConfig } from '@/config'
import { GUIDES, guidePath } from '@/lib/guides'
import { buildPageMetadata } from '@/lib/page-metadata'

const title = 'Guides'
const description =
  'How private XMR and ZANO swaps work on Leprechaun Swap: the Private tab, kyc.rip A/A routes, and how this site differs from a custodial exchange. Not THORChain pools.'
const canonical = `${AppConfig.baseUrl}/guides`
const indexMetadata = buildPageMetadata({ title, description })

export const metadata: Metadata = {
  ...indexMetadata,
  alternates: { canonical },
  openGraph: { ...indexMetadata.openGraph, url: canonical }
}

export default function GuidesPage() {
  return (
    <main lang="en" className="bg-body min-h-screen">
      <Header />
      <article className="mx-auto w-full max-w-3xl px-4 py-8 pb-28">
        <h1 className="text-txt-high-contrast text-3xl font-bold">Guides</h1>
        <p className="text-txt-med-contrast mt-3 text-sm leading-relaxed">
          These pages explain the Private tab. XMR and ZANO there are third-party swaps through exchanges that kyc.rip rates no-KYC and no-logs. They are
          not THORChain swaps. Native THORChain Monero swaps are not live. The{' '}
          <Link className="underline" href="/monero">
            launch tracker
          </Link>{' '}
          is a separate status page.
        </p>
        <ul className="mt-8 space-y-3">
          {GUIDES.map(page => (
            <li key={page.slug}>
              <Link href={guidePath(page)} className="bg-modal hover:border-menu-gold block rounded-2xl border px-4 py-3 transition-colors">
                <span className="text-txt-high-contrast font-semibold">{page.title}</span>
                <span className="text-txt-med-contrast mt-1 block text-sm">{page.blurb}</span>
              </Link>
            </li>
          ))}
        </ul>
      </article>
      <Footer />
    </main>
  )
}
