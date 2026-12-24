import type { Metadata } from 'next'
import { AppConfig } from '@/config'
import { listingImagesFromStored, publicListingImage } from './image'
import { getListing, sellerProfile } from './service'

export const BAZAAR_TITLE = 'Leprechaun Bazaar — No-KYC Monero Marketplace'
export const BAZAAR_DESCRIPTION =
  'Non-custodial Monero marketplace. Pay the seller directly with XMRPay. No KYC and no email.'

export const BAZAAR_OG_IMAGE_PATH = '/bazaar-og-image.png'
export const BAZAAR_OG_IMAGE_WIDTH = 1200
export const BAZAAR_OG_IMAGE_HEIGHT = 630

const bazaarOgImage = {
  url: `${AppConfig.baseUrl}${BAZAAR_OG_IMAGE_PATH}`,
  width: BAZAAR_OG_IMAGE_WIDTH,
  height: BAZAAR_OG_IMAGE_HEIGHT,
  alt: 'Leprechaun Bazaar',
  type: 'image/png'
}

type ShareImage = {
  url: string
  alt: string
  width?: number
  height?: number
  type?: string
}

export function bazaarShareMetadata(input: {
  title: string
  description: string
  path: string
  imageUrl?: string | null
  imageAlt?: string
  imageWidth?: number
  imageHeight?: number
  imageType?: string
}): Metadata {
  const image: ShareImage = input.imageUrl
    ? {
        url: input.imageUrl,
        alt: input.imageAlt || input.title,
        ...(input.imageWidth && input.imageHeight ? { width: input.imageWidth, height: input.imageHeight } : {}),
        ...(input.imageType ? { type: input.imageType } : {})
      }
    : bazaarOgImage
  const url = `${AppConfig.baseUrl}${input.path}`
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical: url },
    openGraph: {
      title: input.title,
      description: input.description,
      url,
      siteName: 'Leprechaun Bazaar',
      type: 'website',
      locale: 'en_US',
      images: [image]
    },
    twitter: {
      card: 'summary_large_image',
      site: AppConfig.xHandle,
      creator: AppConfig.xHandle,
      title: input.title,
      description: input.description,
      images: [image]
    }
  }
}

export function bazaarLayoutMetadata(): Metadata {
  return bazaarShareMetadata({
    title: BAZAAR_TITLE,
    description: BAZAAR_DESCRIPTION,
    path: '/bazaar'
  })
}

export function bazaarChatMetadata(): Metadata {
  return bazaarShareMetadata({
    title: 'Bazaar Chat · Leprechaun Bazaar',
    description: 'Members-only community chat for signed-in Leprechaun Bazaar accounts. Sign in with a password or PGP key to read and post.',
    path: '/bazaar/chat'
  })
}

function clip(value: string, max: number): string {
  const text = value.replaceAll(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  return `${text.slice(0, max - 1).trimEnd()}…`
}

function rasterSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const width = bytes.readUInt32BE(16)
    const height = bytes.readUInt32BE(20)
    return width > 0 && height > 0 ? { width, height } : null
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) break
      const marker = bytes[offset + 1] ?? 0
      const size = bytes.readUInt16BE(offset + 2)
      if (marker >= 0xc0 && marker <= 0xc3) {
        const height = bytes.readUInt16BE(offset + 5)
        const width = bytes.readUInt16BE(offset + 7)
        return width > 0 && height > 0 ? { width, height } : null
      }
      if (size < 2) break
      offset += 2 + size
    }
  }
  if (
    bytes.length >= 30 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    const chunk = bytes.subarray(12, 16).toString('ascii')
    if (chunk === 'VP8X' && bytes.length >= 30) {
      const width = 1 + bytes[24]! + (bytes[25]! << 8) + (bytes[26]! << 16)
      const height = 1 + bytes[27]! + (bytes[28]! << 8) + (bytes[29]! << 16)
      return width > 0 && height > 0 ? { width, height } : null
    }
    if (chunk === 'VP8 ' && bytes.length >= 30) {
      const width = bytes.readUInt16LE(26) & 0x3fff
      const height = bytes.readUInt16LE(28) & 0x3fff
      return width > 0 && height > 0 ? { width, height } : null
    }
    if (chunk === 'VP8L' && bytes.length >= 25) {
      const bits = bytes.readUInt32LE(21)
      const width = (bits & 0x3fff) + 1
      const height = ((bits >> 14) & 0x3fff) + 1
      return width > 0 && height > 0 ? { width, height } : null
    }
  }
  return null
}

export async function listingShareMetadata(id: string): Promise<Metadata> {
  const fallback = bazaarShareMetadata({
    title: BAZAAR_TITLE,
    description: BAZAAR_DESCRIPTION,
    path: `/bazaar/listing/${encodeURIComponent(id)}`
  })
  try {
    const listing = await getListing(id)
    if (!listing) return fallback
    const coverOk = Boolean(publicListingImage(listing.image) || listingImagesFromStored(null, listing.image)[0])
    const cover = coverOk ? await listingCoverImage(listing.id) : null
    const size = cover ? rasterSize(cover.bytes) : null
    const description = clip(`${listing.priceXmr} XMR · sold by ${listing.seller}. ${listing.summary}`, 200)
    return bazaarShareMetadata({
      title: `${listing.title} · ${listing.priceXmr} XMR`,
      description,
      path: `/bazaar/listing/${listing.id}`,
      imageUrl: cover ? `${AppConfig.baseUrl}/api/bazaar/listings/${listing.id}/cover` : null,
      imageAlt: listing.title,
      imageWidth: size?.width,
      imageHeight: size?.height,
      imageType: cover?.type
    })
  } catch {
    return fallback
  }
}

export async function sellerShareMetadata(username: string): Promise<Metadata> {
  const safeName = username.trim().toLowerCase()
  const fallback = bazaarShareMetadata({
    title: BAZAAR_TITLE,
    description: BAZAAR_DESCRIPTION,
    path: `/bazaar/seller/${encodeURIComponent(safeName || username)}`
  })
  try {
    const profile = await sellerProfile(safeName)
    if (!profile) return fallback
    const pgp = profile.pgpFingerprint ? `PGP ${profile.pgpFingerprint}` : 'No PGP key linked'
    const bio = profile.bio.trim() ? clip(profile.bio, 140) : 'No bio yet.'
    return bazaarShareMetadata({
      title: `${profile.username} · Leprechaun Bazaar`,
      description: clip(`${bio} · ${pgp}`, 200),
      path: `/bazaar/seller/${profile.username}`
    })
  } catch {
    return fallback
  }
}

export async function listingCoverImage(id: string): Promise<{ bytes: Buffer; type: string } | null> {
  if (!/^lst_[a-z0-9]+$/.test(id)) return null
  try {
    const listing = await getListing(id)
    const dataUrl = publicListingImage(listing?.image)
    if (!dataUrl) return null
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl)
    if (!match) return null
    return {
      bytes: Buffer.from(match[2], 'base64'),
      type: match[1] === 'jpeg' ? 'image/jpeg' : `image/${match[1]}`
    }
  } catch {
    return null
  }
}
