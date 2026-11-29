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
  description:
    'The luckiest way to swap native BTC, ETH, SOL & more via THORChain. No bridges, no wrapping, no accounts.',
  baseUrl: 'https://www.leprechaunswap.io',
  providers: [ProviderName.THORCHAIN, ProviderName.MAYACHAIN],
  privateProvider: ProviderName.HOUDINI,
  favicon: '/clover.png',
  logo: '/logo.png',
  logoLink: 'https://www.leprechaunswap.io',
  gtag: 'G-VZ0FQ1WC7G',
  pixelId: 'qki4a',
  pixelEvent: 'tw-qki4a-qop3i',
  affiliateLink: 'https://affiliate.thorchain.org',
  telegramLink: 'https://t.me/thorchain_org',
  privacyPolicyLink: '/privacy',
  tosLink: '/terms',
  supportEmail: 'support@thorchain.org'
}

export const PRIMARY_HOST = 'www.leprechaunswap.io'

export const SUBDOMAIN_ROUTES = [
  { path: '/tcy', host: 'tcy.thorchain.org' },
  { path: '/bond', host: 'bond.thorchain.org' },
  { path: '/memo', host: 'memo.thorchain.org' },
  { path: '/pool', host: 'pool.thorchain.org' },
  { path: '/thorname', host: 'thorname.thorchain.org' },
  { path: '/affiliate', host: 'affiliate.thorchain.org' }
] as const
