import type { MetadataRoute } from 'next'
import { AppConfig } from '@/config'

const paths = ['', '/about', '/contact', '/faq', '/leprechaun'] as const

export default function sitemap(): MetadataRoute.Sitemap {
  return paths.map(path => ({
    url: `${AppConfig.baseUrl}${path}`,
    lastModified: new Date(),
    changeFrequency: path === '' ? 'daily' : 'monthly',
    priority: path === '' ? 1 : path === '/faq' ? 0.7 : 0.5
  }))
}
