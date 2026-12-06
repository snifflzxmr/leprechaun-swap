import { AppConfig } from '@/config'

// The header crops the top square of this poster (mascot, then the wordmark).
// Same-origin load, then a local canvas, so a card that draws it is not tainted.

let loading: Promise<HTMLImageElement> | undefined
let prepared: Promise<HTMLCanvasElement> | undefined

export function loadSiteLogo(): Promise<HTMLImageElement> {
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('logo'))
      image.src = AppConfig.logo
    })
  }
  return loading
}

// Near-black backdrop on the poster becomes transparent so the mascot sits on the card.
export function mascotSource(image: HTMLImageElement): HTMLCanvasElement {
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = side
  canvas.height = side
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.drawImage(image, 0, 0, side, side, 0, 0, side, side)
  const frame = ctx.getImageData(0, 0, side, side)
  const pixels = frame.data
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i] ?? 0
    const g = pixels[i + 1] ?? 0
    const b = pixels[i + 2] ?? 0
    const peak = Math.max(r, g, b)
    if (peak < 18) pixels[i + 3] = 0
    else if (peak < 42) pixels[i + 3] = Math.round((pixels[i + 3] ?? 0) * ((peak - 18) / 24))
  }
  ctx.putImageData(frame, 0, 0)
  return canvas
}

export function loadMascot(): Promise<HTMLCanvasElement> {
  if (!prepared) prepared = loadSiteLogo().then(mascotSource)
  return prepared
}
