import { ProviderName } from '@tcswap/helpers'

// Fixed brand config for the Leprechaun Swap fork of swap.thorchain.
// baseUrl is the canonical public origin for crawlers, Open Graph, and
// schema. The logo is a relative home link (see logoHref) so a click stays
// on the host that served the page, including the Tor onion mirror.
// Token/price loading is fixed by the env vars in .env.production.example,
// not by this file.

export const AppConfig = {
  id: 'leprechaun',
  appName: 'Leprechaun Swap',
  title: 'Leprechaun Swap – Magical Native Swaps',
  description: 'Swap native BTC, ETH, SOL and more. No account. No KYC. Your keys.',
  baseUrl: 'https://www.leprechaunswap.io',
  providers: [ProviderName.THORCHAIN, ProviderName.MAYACHAIN],
  // Loaded by next.config, which cannot resolve the app path alias, so this stays a string here.
  privateProvider: 'KYCRIP' as ProviderName,
  favicon: '/favicon.ico',
  logo: '/logo.png',
  affiliateLink: '',
  privacyPolicyLink: '/privacy',
  tosLink: '/terms',
  supportEmail: 'snifflz@leprechaunswap.io',
  xHandle: '@LeprechaunSwap',
  xUrl: 'https://x.com/LeprechaunSwap',
  telegramLink: 'https://t.me/leprechaunswap'
}

// Public profiles linked from the footer, menu, contact page, and schema.org sameAs.
export const officialChannels = [
  { name: 'X', label: AppConfig.xHandle, href: AppConfig.xUrl, text: AppConfig.xHandle },
  { name: 'Telegram', label: 'Telegram', href: AppConfig.telegramLink, text: AppConfig.telegramLink }
] as const

export const PRIMARY_HOST = 'www.leprechaunswap.io'

// No off-site tool redirects. /tcy, /bond, /memo, /pool, /thorname, and /affiliate
// stay on this origin (local pages where they exist, otherwise 404).
export const SUBDOMAIN_ROUTES: readonly { path: string; host: string }[] = []
