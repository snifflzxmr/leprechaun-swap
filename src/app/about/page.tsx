import type { Metadata } from 'next'
import Link from 'next/link'
import { Footer } from '@/components/footer/footer'
import { PlainSiteHeader } from '@/components/plain-site-header'
import { AppConfig } from '@/config'
import { NonceScript } from '@/components/nonce-script'
import { jsonForInlineScript } from '@/lib/json-script'

export const metadata: Metadata = {
  title: 'About Leprechaun Swap',
  description: 'How Leprechaun Swap provides native, self-custodial cross-chain swaps.',
  alternates: { canonical: `${AppConfig.baseUrl}/about` },
  openGraph: {
    title: 'About Leprechaun Swap',
    description: 'Native, self-custodial cross-chain swaps.',
    url: `${AppConfig.baseUrl}/about`,
    siteName: 'Leprechaun Swap',
    type: 'website'
  }
}

const aboutJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'AboutPage',
  '@id': `${AppConfig.baseUrl}/about#webpage`,
  name: 'About Leprechaun Swap',
  url: `${AppConfig.baseUrl}/about`,
  isPartOf: { '@id': `${AppConfig.baseUrl}/#website` },
  about: { '@id': `${AppConfig.baseUrl}/#webapplication` }
}

export default function AboutPage() {
  return (
    <main lang="en" className="bg-body min-h-screen">
      <PlainSiteHeader />
      <NonceScript type="application/ld+json" html={jsonForInlineScript(aboutJsonLd)} />
      <article className="container mx-auto max-w-3xl px-4 pt-10 pb-28">
        <h1 className="text-txt-high-contrast text-3xl font-bold">About Leprechaun Swap</h1>
        <div className="text-txt-med-contrast mt-6 space-y-8 text-sm leading-relaxed">
          <section>
            <h2 className="text-txt-high-contrast text-xl font-semibold">Native cross-chain swaps</h2>
            <p className="mt-3">
              Leprechaun Swap is a public web interface for exchanging native crypto assets across blockchains. It
              does not require wrapped assets, a centralized exchange account, or custody by this website.
            </p>
          </section>
          <section>
            <h2 className="text-txt-high-contrast text-xl font-semibold">Self-custody</h2>
            <p className="mt-3">
              Connected-wallet transactions are signed locally by the user. External Wallet Mode lets a user send funds from a self-custody wallet to a
              time-limited deposit address. Leprechaun Swap does not hold private keys, sign transactions for users, or custody funds.
            </p>
          </section>
          <section>
            <h2 className="text-txt-high-contrast text-xl font-semibold">Open integrations</h2>
            <p className="mt-3">
              The interface is open source. Developers and AI agents can use the public documentation, OpenAPI description, Agent Skills, and
              read-only MCP tools without creating an account.
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5">
              <li>
                <Link className="underline" href="/developers">
                  Developer resources
                </Link>
              </li>
              <li>
                <a className="underline" href="https://github.com/snifflzxmr/leprechaun-swap" rel="noopener noreferrer" target="_blank">
                  Source code
                </a>
              </li>
              <li>
                <Link className="underline" href="/contact">
                  Contact and support
                </Link>
              </li>
            </ul>
          </section>
        </div>
      </article>
      <Footer minimal />
    </main>
  )
}
