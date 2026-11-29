import { ProviderName } from '@tcswap/helpers'

export const AppConfig = {
  id: 'leprechaun',
  appName: 'Leprechaun Swap',
  title: 'Leprechaun Swap – Magical Native Swaps',
  description:
    'The luckiest way to swap native BTC, ETH, SOL & more via THORChain. No bridges, no wrapping, no accounts.',
  baseUrl: 'http://localhost:3000',
  providers: [ProviderName.THORCHAIN, ProviderName.MAYACHAIN],
  // The PRIVATE tab quotes this provider alone; its assets are listed only there.
  privateProvider: ProviderName.HOUDINI,
  favicon: '/clover.png',
  logo: '/logo.png',
  logoLink: 'http://localhost:3000',
  gtag: 'G-VZ0FQ1WC7G',
  pixelId: 'qki4a',
  pixelEvent: 'tw-qki4a-qop3i',
  affiliateLink: 'https://affiliate.thorchain.org',
  telegramLink: 'https://t.me/thorchain_org',
  privacyPolicyLink: 'https://www.thorchain.org/privacy-policy',
  tosLink: 'https://www.thorchain.org/terms-of-use',
  supportEmail: 'contact@thorchain.org'
}

export const PRIMARY_HOST = 'swap.thorchain.org'

export const SUBDOMAIN_ROUTES = [
  { path: '/tcy', host: 'tcy.thorchain.org' },
  { path: '/bond', host: 'bond.thorchain.org' },
  { path: '/memo', host: 'memo.thorchain.org' },
  { path: '/pool', host: 'pool.thorchain.org' },
  { path: '/thorname', host: 'thorname.thorchain.org' },
  { path: '/affiliate', host: 'affiliate.thorchain.org' }
] as const
