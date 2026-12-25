import { AppConfig } from '@/config'
import { LISTING_ID_RE } from './flags'

export type ListingSharePayload = {
  title: string
  text: string
  url: string
}

export function listingSharePath(id: string): string | null {
  if (!LISTING_ID_RE.test(id)) return null
  return `/bazaar/listing/${id}`
}

export function listingShareOrigin(origin?: string | null): string {
  const raw = (origin ?? '').trim()
  if (!raw) return AppConfig.baseUrl
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return AppConfig.baseUrl
    return url.origin
  } catch {
    return AppConfig.baseUrl
  }
}

export function listingShareUrl(id: string, origin?: string | null): string | null {
  const path = listingSharePath(id)
  if (!path) return null
  return `${listingShareOrigin(origin)}${path}`
}

export function listingSharePayload(input: {
  id: string
  title: string
  priceXmr?: string | null
  origin?: string | null
}): ListingSharePayload | null {
  const url = listingShareUrl(input.id, input.origin)
  if (!url) return null
  const title = input.title.replaceAll(/\s+/g, ' ').trim() || 'Leprechaun Bazaar listing'
  const price = (input.priceXmr ?? '').trim()
  return {
    title,
    text: price ? `${title} · ${price} XMR` : title,
    url
  }
}
