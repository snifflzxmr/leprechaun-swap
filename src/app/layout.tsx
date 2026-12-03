import type { Metadata } from 'next'
import Script from 'next/script'
import { DM_Sans, Noto_Sans_Runic } from 'next/font/google'
import { ThemeProvider } from 'next-themes'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages } from 'next-intl/server'
import { Toaster } from '@/components/ui/sonner'
import { WebMcpTools } from '@/components/webmcp-tools'
import { ChatwootWidget } from '@/components/chatwoot-widget'
import { ReactQueryProvider } from '@/components/react-query/react-query-provider'
import { WalletStoreHydration } from '@/components/wallet-store-hydration'
import { ReferralCapture } from '@/components/referral-capture'
import { AppConfig } from '@/config'
import { OnionDialogHost } from '@/components/onion-site'
import { onionHostInitScript } from '@/lib/onion'
import { themeInitScript } from '@/lib/theme-init'
import { getLangDir, type Locale } from '@/i18n/config'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(AppConfig.baseUrl),
  title: AppConfig.title,
  icons: {
    icon: [
      { url: AppConfig.favicon, sizes: '48x48', type: 'image/x-icon' },
      { url: '/icon.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }]
  },
  appleWebApp: {
    capable: true,
    title: AppConfig.appName,
    statusBarStyle: 'black-translucent'
  },
  openGraph: {
    title: AppConfig.title,
    description: AppConfig.description,
    url: AppConfig.baseUrl,
    siteName: AppConfig.appName,
    images: [
      {
        url: `${AppConfig.baseUrl}/og-image.png`,
        width: 1200,
        height: 630,
        alt: AppConfig.appName
      }
    ],
    type: 'website',
    locale: 'en_US'
  },
  twitter: {
    card: 'summary_large_image',
    title: AppConfig.title,
    description: AppConfig.description,
    site: AppConfig.xHandle,
    creator: AppConfig.xHandle,
    images: [
      {
        url: `${AppConfig.baseUrl}/og-image.png`,
        width: 1200,
        height: 630,
        alt: AppConfig.appName
      }
    ]
  },
  verification: {
    google: 'MWABJkMWVW-TIfLuXops2ZuVAYv71PSmQ6Iz6IGvu08'
  }
}

// JSON-LD structured data so search engines and AI agents can parse the
// site's identity programmatically.
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${AppConfig.baseUrl}/#organization`,
      name: AppConfig.appName,
      url: AppConfig.baseUrl,
      logo: `${AppConfig.baseUrl}/logo.png`,
      sameAs: [AppConfig.xUrl],
      contactPoint: {
        '@type': 'ContactPoint',
        email: AppConfig.supportEmail,
        contactType: 'customer support'
      }
    },
    {
      '@type': 'WebSite',
      '@id': `${AppConfig.baseUrl}/#website`,
      name: AppConfig.appName,
      url: AppConfig.baseUrl,
      publisher: { '@id': `${AppConfig.baseUrl}/#organization` }
    },
    {
      '@type': 'WebApplication',
      '@id': `${AppConfig.baseUrl}/#webapplication`,
      name: AppConfig.appName,
      url: AppConfig.baseUrl,
      description: AppConfig.description,
      applicationCategory: 'FinanceApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      image: `${AppConfig.baseUrl}/og-image.png`,
      isPartOf: { '@id': `${AppConfig.baseUrl}/#website` },
      sameAs: [AppConfig.xUrl],
      subjectOf: { '@id': `${AppConfig.baseUrl}/developers#webpage` },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD'
      },
      publisher: { '@id': `${AppConfig.baseUrl}/#organization` }
    }
  ]
}

const dmSans = DM_Sans({
  variable: '--font-dm',
  display: 'swap',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700']
})

const notoRunic = Noto_Sans_Runic({
  variable: '--font-runic',
  display: 'swap',
  weight: '400',
  subsets: ['runic']
})

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = (await getLocale()) as Locale
  const messages = await getMessages()

  return (
    <html lang={locale} dir={getLangDir(locale)} data-brand={AppConfig.id} suppressHydrationWarning>
      <head>
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script id="onion-host" dangerouslySetInnerHTML={{ __html: onionHostInitScript }} />
        <script id="reveal-ready" dangerouslySetInnerHTML={{ __html: `document.documentElement.classList.add('reveal-ready')` }} />
      </head>
      {AppConfig.gtag && (
        <>
          <Script id="ga-src" src={`https://www.googletagmanager.com/gtag/js?id=${AppConfig.gtag}`} />
          <Script
            id="ga-init"
            dangerouslySetInnerHTML={{
              __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${AppConfig.gtag}',{anonymize_ip:true,allow_google_signals:false,allow_ad_personalization_signals:false});`
            }}
          />
        </>
      )}
      {AppConfig.pixelId && (
        <Script
          dangerouslySetInnerHTML={{
            __html: `!function(e,t,n,s,u,a){e.twq||(s=e.twq=function(){s.exe?s.exe.apply(s,arguments):s.queue.push(arguments);},s.version='1.1',s.queue=[],u=t.createElement(n),u.async=!0,u.src='https://static.ads-twitter.com/uwt.js',a=t.getElementsByTagName(n)[0],a.parentNode.insertBefore(u,a))}(window,document,'script');twq('config','${AppConfig.pixelId}')`
          }}
        />
      )}
      <body className={`${dmSans.variable} ${notoRunic.variable} bg-body font-sans antialiased`}>
        {/* Agent discovery links; React hoists them into <head>. */}
        <link rel="mcp-server-card" type="application/mcp-server-card+json" href="/.well-known/mcp/server-card.json" />
        <link rel="ai-catalog" type="application/json" href="/.well-known/ai-catalog.json" />
        <link rel="ard" type="application/json" href="/.well-known/ard.json" />
        <link rel="alternate" type="text/markdown" title="llms.txt" href="/llms.txt" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
        <WebMcpTools />
        <WalletStoreHydration />
        <ReferralCapture />
        <ReactQueryProvider>
          <NextIntlClientProvider locale={locale} messages={messages}>
            <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="theme">
              {children}
              <OnionDialogHost />
              <ChatwootWidget />
            </ThemeProvider>
          </NextIntlClientProvider>
        </ReactQueryProvider>
        <Toaster />
      </body>
    </html>
  )
}
