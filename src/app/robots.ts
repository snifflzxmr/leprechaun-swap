import type { MetadataRoute } from 'next'
import { SIGNAL_ASSET_IDS, signalAsset } from '@/lib/signals/asset'

const signalPaths = [
  '/',
  '/signals',
  '/signals/all',
  '/signals/card',
  ...SIGNAL_ASSET_IDS.filter(id => id !== 'xmr').flatMap(id => [signalAsset(id).pagePath, signalAsset(id).cardPath])
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/' },
      {
        userAgent: 'Twitterbot',
        allow: [
          ...signalPaths,
          '/time-machine',
          '/time-machine/card',
          '/monero',
          '/monero/card',
          '/node',
          '/bazaar',
          '/bazaar-og-image.png',
          '/og-image.png'
        ]
      }
    ],
    sitemap: 'https://www.leprechaunswap.io/sitemap.xml'
  }
}
