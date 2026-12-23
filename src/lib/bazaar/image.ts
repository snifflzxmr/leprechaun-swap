const MAX_IMAGE_BYTES = 300_000
const MAX_AVATAR_BYTES = 500_000
const DATA_URL = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/

export const LISTING_IMAGE_MAX_BYTES = MAX_IMAGE_BYTES
export const AVATAR_IMAGE_MAX_BYTES = MAX_AVATAR_BYTES
export const LISTING_IMAGE_MAX_COUNT = 5

function magicKind(bytes: Buffer): 'png' | 'jpeg' | 'webp' | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return 'png'
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp'
  }
  return null
}

function parseRasterDataUrl(value: unknown, maxBytes: number, maxChars: number, label: string): string | null {
  if (value == null || value === '') return null
  if (typeof value !== 'string') throw new Error(`${label} must be a PNG, JPEG, or WebP image.`)
  const raw = value.trim()
  if (raw.length > maxChars) throw new Error(`${label} is too large.`)
  const lowered = raw.slice(0, 64).toLowerCase()
  if (lowered.startsWith('http:') || lowered.startsWith('https:') || lowered.startsWith('data:image/svg') || lowered.includes('<svg') || lowered.includes('<html')) {
    throw new Error(`${label} must be a PNG, JPEG, or WebP image.`)
  }
  const match = DATA_URL.exec(raw)
  if (!match) throw new Error(`${label} must be a PNG, JPEG, or WebP image.`)
  const declared = match[1] === 'jpeg' ? 'jpeg' : match[1]
  let bytes: Buffer
  try {
    bytes = Buffer.from(match[2], 'base64')
  } catch {
    throw new Error(`${label} must be a PNG, JPEG, or WebP image.`)
  }
  if (bytes.length < 12 || bytes.length > maxBytes) throw new Error(`${label} is too large.`)
  const kind = magicKind(bytes)
  if (!kind || kind !== declared) throw new Error(`${label} must be a PNG, JPEG, or WebP image.`)
  return `data:image/${kind};base64,${bytes.toString('base64')}`
}

/** Accept a self-contained PNG/JPEG/WebP data URL. Reject SVG, HTML, and remote URLs. */
export function parseListingImage(value: unknown): string | null {
  return parseRasterDataUrl(value, MAX_IMAGE_BYTES, 420_000, 'Listing photo')
}

/** Accept a self-contained PNG/JPEG/WebP avatar. Reject SVG, HTML, remote URLs, and oversized payloads. */
export function parseAvatarImage(value: unknown): string | null {
  return parseRasterDataUrl(value, MAX_AVATAR_BYTES, 700_000, 'Profile picture')
}

/** Shop banners use the same PNG/JPEG/WebP magic-byte and size checks as avatars. */
export function parseBannerImage(value: unknown): string | null {
  return parseRasterDataUrl(value, MAX_AVATAR_BYTES, 700_000, 'Shop banner')
}

export function publicListingImage(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    return parseListingImage(value)
  } catch {
    return null
  }
}

export function publicAvatarImage(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    return parseAvatarImage(value)
  } catch {
    return null
  }
}

export function publicBannerImage(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    return parseBannerImage(value)
  } catch {
    return null
  }
}

/** Parse up to 5 listing photos. `images` wins when present; otherwise the legacy `image` field is used. */
export function parseListingImages(body: { images?: unknown; image?: unknown }): string[] {
  if (body.images !== undefined) {
    if (!Array.isArray(body.images)) throw new Error('Listing photos must be a list of PNG, JPEG, or WebP images.')
    if (body.images.length > LISTING_IMAGE_MAX_COUNT) throw new Error('A listing can have at most 5 photos.')
    return body.images.map(item => {
      const parsed = parseListingImage(item)
      if (!parsed) throw new Error('Listing photo must be a PNG, JPEG, or WebP image.')
      return parsed
    })
  }
  const single = parseListingImage(body.image)
  return single ? [single] : []
}

export function listingImagesFromStored(imagesJson: string | null | undefined, imageData: string | null | undefined): string[] {
  if (imagesJson) {
    try {
      const parsed = JSON.parse(imagesJson) as unknown
      if (Array.isArray(parsed)) {
        const images = parsed
          .map(item => publicListingImage(typeof item === 'string' ? item : null))
          .filter((item): item is string => Boolean(item))
          .slice(0, LISTING_IMAGE_MAX_COUNT)
        if (images.length) return images
      }
    } catch {
      // Fall through to the legacy single-image column.
    }
  }
  const cover = publicListingImage(imageData)
  return cover ? [cover] : []
}

export function serializeListingImages(images: string[]): { imagesJson: string | null; cover: string | null } {
  return {
    imagesJson: images.length ? JSON.stringify(images) : null,
    cover: images[0] ?? null
  }
}
