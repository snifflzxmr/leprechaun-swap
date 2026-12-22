const MAX_IMAGE_BYTES = 300_000
const DATA_URL = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/

export const LISTING_IMAGE_MAX_BYTES = MAX_IMAGE_BYTES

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

/** Accept a self-contained PNG/JPEG/WebP data URL. Reject SVG, HTML, and remote URLs. */
export function parseListingImage(value: unknown): string | null {
  if (value == null || value === '') return null
  if (typeof value !== 'string') throw new Error('Listing photo must be a PNG, JPEG, or WebP image.')
  const raw = value.trim()
  if (raw.length > 420_000) throw new Error('Listing photo is too large.')
  const lowered = raw.slice(0, 64).toLowerCase()
  if (lowered.startsWith('http:') || lowered.startsWith('https:') || lowered.startsWith('data:image/svg') || lowered.includes('<svg') || lowered.includes('<html')) {
    throw new Error('Listing photo must be a PNG, JPEG, or WebP image.')
  }
  const match = DATA_URL.exec(raw)
  if (!match) throw new Error('Listing photo must be a PNG, JPEG, or WebP image.')
  const declared = match[1] === 'jpeg' ? 'jpeg' : match[1]
  let bytes: Buffer
  try {
    bytes = Buffer.from(match[2], 'base64')
  } catch {
    throw new Error('Listing photo must be a PNG, JPEG, or WebP image.')
  }
  if (bytes.length < 12 || bytes.length > MAX_IMAGE_BYTES) throw new Error('Listing photo is too large.')
  const kind = magicKind(bytes)
  if (!kind || kind !== declared) throw new Error('Listing photo must be a PNG, JPEG, or WebP image.')
  return `data:image/${kind};base64,${bytes.toString('base64')}`
}

export function publicListingImage(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    return parseListingImage(value)
  } catch {
    return null
  }
}
