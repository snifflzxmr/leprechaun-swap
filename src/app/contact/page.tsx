import type { Metadata } from 'next'
import Link from 'next/link'
import { Footer } from '@/components/footer/footer'
import { AppConfig, officialChannels } from '@/config'
import { NonceScript } from '@/components/nonce-script'
import { jsonForInlineScript } from '@/lib/json-script'

export const metadata: Metadata = {
  title: 'Contact Leprechaun Swap',
  description: 'Official support and community channels for Leprechaun Swap.',
  alternates: { canonical: `${AppConfig.baseUrl}/contact` },
  openGraph: {
    title: 'Contact Leprechaun Swap',
    description: 'Support and community channels for Leprechaun Swap.',
    url: `${AppConfig.baseUrl}/contact`,
    siteName: 'Leprechaun Swap',
    type: 'website'
  }
}

const contactJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'ContactPage',
  '@id': `${AppConfig.baseUrl}/contact#webpage`,
  name: 'Contact Leprechaun Swap',
  url: `${AppConfig.baseUrl}/contact`,
  isPartOf: { '@id': `${AppConfig.baseUrl}/#website` },
  mainEntity: { '@id': `${AppConfig.baseUrl}/#organization` }
}

export default function ContactPage() {
  return (
    <main lang="en" className="bg-body min-h-screen">
      <header className="border-b">
        <div className="container mx-auto flex items-center justify-between p-4">
          <Link href="/" className="text-txt-high-contrast text-sm font-semibold">
            Leprechaun Swap
          </Link>
          <Link href="/" className="text-txt-med-contrast text-sm underline">
            Open the swap interface
          </Link>
        </div>
      </header>
      <NonceScript type="application/ld+json" html={jsonForInlineScript(contactJsonLd)} />
      <article className="container mx-auto max-w-3xl px-4 pt-10 pb-28">
        <h1 className="text-txt-high-contrast text-3xl font-bold">Contact Leprechaun Swap</h1>
        <div className="text-txt-med-contrast mt-6 space-y-8 text-sm leading-relaxed">
          <section>
            <h2 className="text-txt-high-contrast text-xl font-semibold">Support</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                Email:{' '}
                <a className="underline" href={`mailto:${AppConfig.supportEmail}`}>
                  {AppConfig.supportEmail}
                </a>
              </li>
            </ul>
          </section>
          <section>
            <h2 className="text-txt-high-contrast text-xl font-semibold">Community</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              {officialChannels.map(channel => (
                <li key={channel.href}>
                  {channel.name}:{' '}
                  <a className="underline" href={channel.href} rel="noopener noreferrer" target="_blank">
                    {channel.text}
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="text-txt-high-contrast text-xl font-semibold">Bugs and developer questions</h2>
            <p className="mt-3">
              Report reproducible interface issues by email to {AppConfig.supportEmail} or through the public source repository. Do not include wallet
              secrets, private account data, or confidential credentials.
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5">
              <li>
                <a className="underline" href="https://github.com/snifflzxmr/leprechaun-swap/issues" rel="noopener noreferrer" target="_blank">
                  GitHub issues
                </a>
              </li>
              <li>
                <Link className="underline" href="/developers">
                  Developer resources
                </Link>
              </li>
            </ul>
          </section>
          <section>
            <h2 className="text-txt-high-contrast text-xl font-semibold">Security warning</h2>
            <p className="mt-3 font-semibold">
              Never send anyone your seed phrase, private key, wallet backup, or signing credentials. Legitimate support will never ask for them.
            </p>
          </section>
        </div>
      </article>
      <Footer minimal />
    </main>
  )
}
