import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { NodePanel } from '@/components/monero/node-panel'
import { NonceScript } from '@/components/nonce-script'
import { AppConfig } from '@/config'
import { jsonForInlineScript } from '@/lib/json-script'
import { moneroNodeLogo } from '@/lib/monero-node-logo'
import { MONERO_NODE_LOGO_ALT, MONERO_NODE_NAME, loadMoneroNodeStatus } from '@/lib/monero-node'

const description =
  'A full, unpruned Monero node over Tor, with restricted RPC on port 18089. Leprechaun Swap does not swap Monero on this node.'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const logo = moneroNodeLogo()
  const image = logo ? `${AppConfig.baseUrl}${logo.png}` : `${AppConfig.baseUrl}/og-image.png`
  return {
    title: MONERO_NODE_NAME,
    description,
    alternates: { canonical: `${AppConfig.baseUrl}/node` },
    openGraph: {
      title: MONERO_NODE_NAME,
      description,
      url: `${AppConfig.baseUrl}/node`,
      siteName: AppConfig.appName,
      type: 'website',
      images: [{ url: image, width: logo ? 512 : 1200, height: logo ? 512 : 630, alt: logo ? MONERO_NODE_LOGO_ALT : MONERO_NODE_NAME }]
    },
    twitter: {
      card: 'summary_large_image',
      title: MONERO_NODE_NAME,
      description,
      images: [image]
    }
  }
}

export default async function NodePage() {
  const [status, trademark] = await Promise.all([
    loadMoneroNodeStatus(),
    getTranslations('footer').then(t => t('moneroNote'))
  ])
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: MONERO_NODE_NAME,
    url: `${AppConfig.baseUrl}/node`,
    description,
    isPartOf: { '@id': `${AppConfig.baseUrl}/#website` }
  }
  return (
    <main className="bg-body min-h-screen">
      <noscript>
        <div role="status" className="border-b border-[var(--gold-edge)] bg-[var(--lawrence)] px-4 py-3 text-center text-sm text-[var(--leah)]">
          <p>JavaScript is off. The address and the instructions are still on this page.</p>
          <p className="mt-1">
            <a className="font-semibold text-[var(--eyebrow)] underline underline-offset-2" href="/nojs/node">
              Open the no-JavaScript page
            </a>
          </p>
        </div>
      </noscript>
      <Header />
      <div className="mx-auto w-full max-w-2xl px-4 py-8 pb-28">
        <NonceScript type="application/ld+json" html={jsonForInlineScript(jsonLd)} />
        <NodePanel status={status} trademark={trademark} />
      </div>
      <Footer />
    </main>
  )
}
