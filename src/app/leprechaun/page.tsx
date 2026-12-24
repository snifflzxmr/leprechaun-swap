import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Footer } from '@/components/footer/footer'
import { GenericButton } from '@/components/generic-button'
import { Header } from '@/components/header/header'
import { AppConfig } from '@/config'

const title = 'Leprechaun Swap'
const description = 'Native cross-chain swaps. No account, no KYC, your keys.'

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${AppConfig.baseUrl}/leprechaun` },
  openGraph: {
    title,
    description,
    url: `${AppConfig.baseUrl}/leprechaun`,
    siteName: 'Leprechaun Swap',
    type: 'website',
    images: [
      {
        url: `${AppConfig.baseUrl}/og-image.png`,
        width: 1200,
        height: 630,
        alt: title,
        type: 'image/png'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    site: AppConfig.xHandle,
    creator: AppConfig.xHandle,
    title,
    description,
    images: [
      {
        url: `${AppConfig.baseUrl}/og-image.png`,
        width: 1200,
        height: 630,
        alt: title,
        type: 'image/png'
      }
    ]
  }
}

const features = [
  {
    title: 'native swaps',
    body: 'swap btc, eth, and other native assets across chains. no wrapping. no bridges. just the coins, on their own chains.'
  },
  {
    title: 'no account, no kyc',
    body: "nobody here is asking for your name, your papers, or a signup flow. if you can sign a transaction, you're in."
  },
  {
    title: 'your keys',
    body: "connect a wallet you already have, or send from self-custody to a deposit address. this site doesn't hold your keys, and it doesn't sign for you."
  },
  {
    title: 'monero, when available',
    body: "an xmr pool isn't live yet. when it is, this interface should list it with the rest of the assets. not a promise — just the plan, when available."
  }
]

const steps = [
  { n: '1', title: 'pick the pair', body: 'choose what you are selling and what you want back.' },
  { n: '2', title: 'use your wallet', body: 'connect one, or skip the connection and send to a deposit address.' },
  { n: '3', title: 'confirm and go', body: 'check the quote, sign or send, and receive native coins on the other side.' }
]

export default function LeprechaunPage() {
  return (
    <main className="bg-body min-h-screen">
      <Header />

      <div className="container mx-auto max-w-5xl px-4 pt-10 pb-16 md:pb-24">
        <section className="flex flex-col items-center text-center">
          <Image
            src="/logo-mark.png"
            alt=""
            width={256}
            height={256}
            sizes="(min-width: 768px) 168px, 120px"
            priority
            className="size-[120px] object-cover md:size-[168px]"
          />
          <h1 className="text-txt-high-contrast mt-6 text-4xl font-bold tracking-tight sm:text-5xl">Leprechaun Swap</h1>
          <p className="text-txt-med-contrast mx-auto mt-4 max-w-xl text-base leading-relaxed sm:text-lg">
            native cross-chain swaps. no account, no kyc, your keys.
          </p>
          <div className="mt-8">
            <GenericButton asChild colorType="3" size="large">
              <Link href="/">Launch App</Link>
            </GenericButton>
          </div>
        </section>

        <section className="mt-16 md:mt-20">
          <h2 className="text-txt-high-contrast text-2xl font-semibold">what you get</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {features.map(feature => (
              <li key={feature.title} className="bg-card rounded-2xl border p-5 text-left">
                <h3 className="text-txt-high-contrast text-lg font-semibold">{feature.title}</h3>
                <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">{feature.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16 md:mt-20">
          <h2 className="text-txt-high-contrast text-2xl font-semibold">how it works</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {steps.map(step => (
              <li key={step.n} className="bg-card rounded-2xl border p-5 text-left">
                <span className="bg-green-default text-txt-green-default inline-flex size-8 items-center justify-center rounded-full text-sm font-semibold">
                  {step.n}
                </span>
                <h3 className="text-txt-high-contrast mt-3 text-lg font-semibold">{step.title}</h3>
                <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-16 text-center md:mt-20">
          <p className="text-txt-med-contrast text-sm">
            updates, when there are any, live on{' '}
            <a
              className="text-txt-high-contrast underline underline-offset-2 hover:text-green-default"
              href={AppConfig.xUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              {AppConfig.xHandle}
            </a>{' '}
            and{' '}
            <a
              className="text-txt-high-contrast underline underline-offset-2 hover:text-green-default"
              href={AppConfig.telegramLink}
              rel="noopener noreferrer"
              target="_blank"
            >
              Telegram
            </a>
            .
          </p>
        </section>
      </div>

      <Footer />
    </main>
  )
}
