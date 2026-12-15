import type { MetadataRoute } from 'next'
import { AppConfig } from '@/config'
import { PAIR_PAGES, pairPath } from '@/lib/pair-pages'

const paths = ['', '/about', '/contact', '/faq', '/leprechaun', '/monero', '/node', '/nojs', '/privacy-proof', '/rescue', '/signals', '/signals/btc', '/status', '/swap', '/time-machine', '/track', '/verify'] as const

export default function sitemap(): MetadataRoute.Sitemap {
  const core = paths.map(path => ({
    url: `${AppConfig.baseUrl}${path}`,
    lastModified: new Date(),
    changeFrequency: path === '/monero' || path === '/node' ? ('hourly' as const) : path === '' ? ('daily' as const) : path === '/swap' || path.startsWith('/swap') ? ('weekly' as const) : ('monthly' as const),
    priority: path === '' ? 1 : path === '/faq' || path === '/swap' ? 0.7 : 0.5
  }))

  const pairs = PAIR_PAGES.map(page => ({
    url: `${AppConfig.baseUrl}${pairPath(page)}`,
    lastModified: new Date(),
    changeFrequency: 'weekly' as const,
    priority: 0.6
  }))

  return [...core, ...pairs]
}
