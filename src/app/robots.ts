import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/' },
      {
        userAgent: 'Twitterbot',
        allow: ['/', '/signals', '/signals/card', '/signals/btc', '/signals/btc/card', '/time-machine', '/time-machine/card', '/monero', '/monero/card', '/node']
      }
    ],
    sitemap: 'https://www.leprechaunswap.io/sitemap.xml'
  }
}
