import { ProviderName } from '@tcswap/helpers'

// Fixed brand config for the Leprechaun Swap fork of swap.thorchain.
// The live deploy had baseUrl and logoLink left at http://localhost:3000,
// which is why canonical/OG/schema links and the logo click target point
// at localhost. Token/price loading is fixed by the env vars in
// .env.production.example, not by this file.

export const AppConfig = {
  id: 'leprechaun',
  appName: 'Leprechaun Swap',
  title: 'Leprechaun Swap – Magical Native Swaps',
  description: 'Swap native BTC, ETH, SOL and more. No account. No KYC. Your keys.',
  baseUrl: 'https://www.leprechaunswap.io',
  providers: [ProviderName.THORCHAIN, ProviderName.MAYACHAIN],
  privateProvider: ProviderName.HOUDINI,
  favicon: '/favicon.ico',
  logo: '/logo.png',
  logoLink: 'https://www.leprechaunswap.io',
  gtag: 'G-VZ0FQ1WC7G',
  pixelId: 'qki4a',
  pixelEvent: 'tw-qki4a-qop3i',
  affiliateLink: '',
  telegramLink: '',
  privacyPolicyLink: '/privacy',
  tosLink: '/terms',
  supportEmail: 'snifflz@leprechaunswap.io',
  xHandle: '@LeprechaunSwap',
  xUrl: 'https://x.com/LeprechaunSwap'
}

export const PRIMARY_HOST = 'www.leprechaunswap.io'

// No off-site tool redirects. /tcy, /bond, /memo, /pool, /thorname, and /affiliate
// stay on this origin (local pages where they exist, otherwise 404).
export const SUBDOMAIN_ROUTES: readonly { path: string; host: string }[] = []
