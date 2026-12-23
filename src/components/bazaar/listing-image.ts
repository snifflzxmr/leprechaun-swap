const MAX_EDGE = 800
const MAX_BYTES = 250_000

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('Could not read that photo.'))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not read that photo.'))
    image.src = src
  })
}

function canvasToDataUrl(canvas: HTMLCanvasElement, type: string, quality: number): string {
  return canvas.toDataURL(type, quality)
}

function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
  return Math.floor((base64.length * 3) / 4)
}

const LISTING_COVER_SRC = /^\/api\/bazaar\/listings\/lst_[a-z0-9]+\/cover$/

export function listingCoverSrc(listingId: string | null | undefined): string | null {
  if (!listingId || !/^lst_[a-z0-9]+$/.test(listingId)) return null
  return `/api/bazaar/listings/${listingId}/cover`
}

export function safeListingImageSrc(value: string | null | undefined): string | null {
  if (!value) return null
  if (value.startsWith('data:image/png;base64,') || value.startsWith('data:image/jpeg;base64,') || value.startsWith('data:image/webp;base64,')) {
    return value
  }
  if (LISTING_COVER_SRC.test(value)) return value
  return null
}

const AVATAR_EDGE = 256
const AVATAR_MAX_BYTES = 500_000

/** Square-crop and compress a profile picture to about 256×256 JPEG/WebP under 500KB. */
export async function compressAvatarImage(file: File): Promise<string> {
  const type = file.type.toLowerCase()
  if (type !== 'image/png' && type !== 'image/jpeg' && type !== 'image/webp') {
    throw new Error('Use a PNG, JPEG, or WebP photo.')
  }
  const original = await readFile(file)
  const image = await loadImage(original)
  const edge = Math.min(image.width, image.height)
  const sx = Math.max(0, Math.round((image.width - edge) / 2))
  const sy = Math.max(0, Math.round((image.height - edge) / 2))
  const canvas = document.createElement('canvas')
  canvas.width = AVATAR_EDGE
  canvas.height = AVATAR_EDGE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not prepare that photo.')
  ctx.drawImage(image, sx, sy, edge, edge, 0, 0, AVATAR_EDGE, AVATAR_EDGE)

  const prefer = type === 'image/webp' ? 'image/webp' : 'image/jpeg'
  let quality = 0.86
  let output = canvasToDataUrl(canvas, prefer, quality)
  while (dataUrlBytes(output) > AVATAR_MAX_BYTES && quality > 0.45) {
    quality -= 0.1
    output = canvasToDataUrl(canvas, prefer, quality)
  }
  if (dataUrlBytes(output) > AVATAR_MAX_BYTES) {
    output = canvasToDataUrl(canvas, 'image/jpeg', 0.45)
  }
  if (dataUrlBytes(output) > AVATAR_MAX_BYTES) throw new Error('Photo is still too large after compression. Try a smaller image.')
  if (!safeListingImageSrc(output)) throw new Error('Use a PNG, JPEG, or WebP photo.')
  return output
}

const BANNER_WIDTH = 1200
const BANNER_HEIGHT = 360
const BANNER_MAX_BYTES = 500_000

/** Resize a shop banner to a wide PNG/JPEG/WebP under the avatar size limit. */
export async function compressBannerImage(file: File): Promise<string> {
  const type = file.type.toLowerCase()
  if (type !== 'image/png' && type !== 'image/jpeg' && type !== 'image/webp') {
    throw new Error('Use a PNG, JPEG, or WebP photo.')
  }
  const original = await readFile(file)
  const image = await loadImage(original)
  const scale = Math.min(1, BANNER_WIDTH / image.width, BANNER_HEIGHT / image.height)
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not prepare that photo.')
  ctx.drawImage(image, 0, 0, width, height)
  const prefer = type === 'image/webp' ? 'image/webp' : 'image/jpeg'
  let quality = 0.86
  let output = canvasToDataUrl(canvas, prefer, quality)
  while (dataUrlBytes(output) > BANNER_MAX_BYTES && quality > 0.45) {
    quality -= 0.1
    output = canvasToDataUrl(canvas, prefer, quality)
  }
  if (dataUrlBytes(output) > BANNER_MAX_BYTES) {
    output = canvasToDataUrl(canvas, 'image/jpeg', 0.45)
  }
  if (dataUrlBytes(output) > BANNER_MAX_BYTES) throw new Error('Photo is still too large after compression. Try a smaller image.')
  if (!safeListingImageSrc(output)) throw new Error('Use a PNG, JPEG, or WebP photo.')
  return output
}

/** Resize and compress a seller photo to a PNG/JPEG/WebP data URL under 250KB. */
export async function compressListingImage(file: File): Promise<string> {
  const type = file.type.toLowerCase()
  if (type !== 'image/png' && type !== 'image/jpeg' && type !== 'image/webp') {
    throw new Error('Use a PNG, JPEG, or WebP photo.')
  }
  const original = await readFile(file)
  const image = await loadImage(original)
  const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height))
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not prepare that photo.')
  ctx.drawImage(image, 0, 0, width, height)

  const prefer = type === 'image/png' ? 'image/png' : type === 'image/webp' ? 'image/webp' : 'image/jpeg'
  let quality = 0.86
  let output = canvasToDataUrl(canvas, prefer, quality)
  while (dataUrlBytes(output) > MAX_BYTES && quality > 0.45) {
    quality -= 0.1
    output = canvasToDataUrl(canvas, prefer === 'image/png' ? 'image/jpeg' : prefer, quality)
  }
  if (dataUrlBytes(output) > MAX_BYTES) {
    output = canvasToDataUrl(canvas, 'image/jpeg', 0.45)
  }
  if (dataUrlBytes(output) > MAX_BYTES) throw new Error('Photo is still too large after compression. Try a smaller image.')
  if (!safeListingImageSrc(output)) throw new Error('Use a PNG, JPEG, or WebP photo.')
  return output
}
