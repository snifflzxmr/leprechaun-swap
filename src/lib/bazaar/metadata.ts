import type { Metadata } from 'next'
import { AppConfig } from '@/config'
import { listingImagesFromStored, publicListingImage } from './image'
import { getListing, sellerProfile } from './service'

export const BAZAAR_TITLE = 'Leprechaun Bazaar — No-KYC Monero Marketplace'
export const BAZAAR_DESCRIPTION =
  'Non-custodial Monero marketplace. Pay the seller directly with XMRPay. No KYC and no email.'

const bazaarOgImage = {
  url: `${AppConfig.baseUrl}/bazaar-logo.png`,
  width: 512,
  height: 512,
  alt: 'Leprechaun Bazaar'
}

export function bazaarShareMetadata(input: {
  title: string
  description: string
  path: string
  imageUrl?: string | null
  imageAlt?: string
}): Metadata {
  const image = input.imageUrl
    ? { url: input.imageUrl, alt: input.imageAlt || input.title }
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
    const imageUrl = coverOk ? `${AppConfig.baseUrl}/api/bazaar/listings/${listing.id}/cover` : null
    const description = clip(`${listing.priceXmr} XMR · sold by ${listing.seller}. ${listing.summary}`, 200)
    return bazaarShareMetadata({
      title: `${listing.title} · ${listing.priceXmr} XMR`,
      description,
      path: `/bazaar/listing/${listing.id}`,
      imageUrl,
      imageAlt: listing.title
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
