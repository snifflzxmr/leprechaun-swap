/** 3D intaglio corner numerals, ported from the v11 shade.py compositor. */

export type Rgb = [number, number, number]

export function parseInk(color: string): Rgb {
  const hex = color.trim()
  if (hex.startsWith('#') && (hex.length === 7 || hex.length === 4)) {
    if (hex.length === 4) {
      return [
        parseInt(hex[1]! + hex[1], 16),
        parseInt(hex[2]! + hex[2], 16),
        parseInt(hex[3]! + hex[3], 16)
      ]
    }
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
  }
  return [29, 59, 40]
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, value))
}

function scaleRgb(rgb: Rgb, factor: number): Rgb {
  return [clampByte(rgb[0] * factor), clampByte(rgb[1] * factor), clampByte(rgb[2] * factor)]
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    clampByte(a[0] * (1 - t) + b[0] * t),
    clampByte(a[1] * (1 - t) + b[1] * t),
    clampByte(a[2] * (1 - t) + b[2] * t)
  ]
}

function shiftMask(mask: Float32Array, width: number, height: number, dx: number, dy: number): Float32Array {
  const out = new Float32Array(width * height)
  const xs0 = Math.max(0, dx)
  const xs1 = Math.min(width, width + dx)
  const ys0 = Math.max(0, dy)
  const ys1 = Math.min(height, height + dy)
  for (let y = ys0; y < ys1; y++) {
    const srcY = y - dy
    for (let x = xs0; x < xs1; x++) {
      out[y * width + x] = mask[srcY * width + (x - dx)]!
    }
  }
  return out
}

function morphMask(mask: Float32Array, width: number, height: number, px: number, mode: 'min' | 'max'): Float32Array {
  const radius = Math.max(0, Math.round(px))
  if (radius === 0) return mask
  const tmp = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let value = mode === 'min' ? 1 : 0
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(width - 1, x + radius)
      for (let xx = x0; xx <= x1; xx++) {
        const sample = mask[y * width + xx]!
        value = mode === 'min' ? Math.min(value, sample) : Math.max(value, sample)
      }
      tmp[y * width + x] = value
    }
  }
  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let value = mode === 'min' ? 1 : 0
      const y0 = Math.max(0, y - radius)
      const y1 = Math.min(height - 1, y + radius)
      for (let yy = y0; yy <= y1; yy++) {
        const sample = tmp[yy * width + x]!
        value = mode === 'min' ? Math.min(value, sample) : Math.max(value, sample)
      }
      out[y * width + x] = value
    }
  }
  return out
}

function blurMask(mask: Float32Array, width: number, height: number, radius: number): Float32Array {
  const r = Math.max(1, Math.round(radius * 2))
  const sigma = Math.max(0.6, radius)
  const kernel: number[] = []
  let sum = 0
  for (let i = -r; i <= r; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma))
    kernel.push(w)
    sum += w
  }
  for (let i = 0; i < kernel.length; i++) kernel[i]! /= sum

  const tmp = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0
      for (let k = -r; k <= r; k++) {
        const xx = Math.max(0, Math.min(width - 1, x + k))
        acc += mask[y * width + xx]! * kernel[k + r]!
      }
      tmp[y * width + x] = acc
    }
  }
  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0
      for (let k = -r; k <= r; k++) {
        const yy = Math.max(0, Math.min(height - 1, y + k))
        acc += tmp[yy * width + x]! * kernel[k + r]!
      }
      out[y * width + x] = acc
    }
  }
  return out
}

function over(dst: Uint8ClampedArray, index: number, rgb: Rgb, alpha: number) {
  if (alpha <= 0) return
  const srcA = Math.max(0, Math.min(1, alpha))
  const dstA = dst[index + 3]! / 255
  const outA = srcA + dstA * (1 - srcA)
  if (outA <= 0) return
  dst[index] = clampByte((rgb[0] * srcA + dst[index]! * dstA * (1 - srcA)) / outA)
  dst[index + 1] = clampByte((rgb[1] * srcA + dst[index + 1]! * dstA * (1 - srcA)) / outA)
  dst[index + 2] = clampByte((rgb[2] * srcA + dst[index + 2]! * dstA * (1 - srcA)) / outA)
  dst[index + 3] = clampByte(outA * 255)
}

function mixInto(dst: Uint8ClampedArray, index: number, rgb: Rgb, alpha: number) {
  if (alpha <= 0 || dst[index + 3]! <= 0) return
  const t = Math.max(0, Math.min(1, alpha))
  dst[index] = clampByte(dst[index]! * (1 - t) + rgb[0] * t)
  dst[index + 1] = clampByte(dst[index + 1]! * (1 - t) + rgb[1] * t)
  dst[index + 2] = clampByte(dst[index + 2]! * (1 - t) + rgb[2] * t)
}

export function shadeMetrics(maskHeight: number) {
  const h = Math.max(8, maskHeight)
  return {
    offset: Math.max(2, Math.round(h * 0.035)),
    strokePx: Math.max(2, Math.round(h * 0.028)),
    hatchPeriod: Math.max(4, Math.round(h * 0.055)),
    inlineWidth: Math.max(1, Math.round(h * 0.018))
  }
}

export function maskFromImageData(data: Uint8ClampedArray, width: number, height: number): Float32Array {
  const mask = new Float32Array(width * height)
  for (let i = 0; i < width * height; i++) mask[i] = data[i * 4 + 3]! / 255
  return mask
}

export function shadedInkFitsEllipse(
  mask: Float32Array,
  width: number,
  height: number,
  a: number,
  b: number
): boolean {
  let minY = height
  let maxY = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]! > 0.16) {
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  const metrics = shadeMetrics(Math.max(8, maxY - minY + 1))
  const dilated = morphMask(mask, width, height, metrics.strokePx, 'max')
  const shadow = shiftMask(dilated, width, height, metrics.offset, metrics.offset)
  const cx = (width - 1) / 2
  const cy = (height - 1) / 2
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ink = Math.max(dilated[y * width + x]!, shadow[y * width + x]!)
      if (ink <= 0.16) continue
      const dx = (x - cx) / a
      const dy = (y - cy) / b
      if (dx * dx + dy * dy > 1) return false
    }
  }
  return true
}

export function renderShadedNumeral(
  mask: Float32Array,
  width: number,
  height: number,
  ink: Rgb,
  dark: boolean,
  gold: boolean
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4)
  let minY = height
  let maxY = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]! > 0.08) {
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  const metrics = shadeMetrics(Math.max(8, maxY - minY + 1))
  const dilated = morphMask(mask, width, height, metrics.strokePx, 'max')
  const inner = morphMask(mask, width, height, metrics.strokePx + 1, 'min')
  const inset = Math.max(2, metrics.strokePx)
  const e1 = morphMask(mask, width, height, inset, 'min')
  const e2 = morphMask(mask, width, height, inset + metrics.inlineWidth, 'min')
  const inlineRing = new Float32Array(width * height)
  for (let i = 0; i < inlineRing.length; i++) inlineRing[i] = Math.max(0, e1[i]! - e2[i]!)
  const inlineShifted = shiftMask(inlineRing, width, height, -1, -1)

  let stroke: Rgb
  let shadow: Rgb
  let hatchCol: Rgb
  let inline: Rgb
  let shadowA: number
  const body: Rgb = ink
  if (dark) {
    stroke = scaleRgb(ink, 1.08)
    shadow = [0, 0, 0]
    hatchCol = scaleRgb(ink, 0.55)
    inline = mixRgb(scaleRgb(ink, 0.45), [255, 250, 230], 0.55)
    shadowA = 0.55
  } else {
    stroke = scaleRgb(ink, 0.45)
    shadow = scaleRgb(ink, 0.25)
    hatchCol = scaleRgb(ink, 0.45)
    inline = [250, 246, 232]
    shadowA = 0.45
  }
  if (gold) {
    stroke = dark ? [70, 44, 6] : [92, 60, 8]
    shadow = dark ? [0, 0, 0] : [60, 40, 6]
    hatchCol = [150, 100, 18]
    inline = [255, 248, 214]
  }

  const shiftedShadow = blurMask(shiftMask(mask, width, height, metrics.offset, metrics.offset), width, height, 1.2)
  const hatchOn = gold ? 0.22 : 0.28

  for (let y = 0; y < height; y++) {
    const t = height <= 1 ? 0 : y / (height - 1)
    let goldBody: Rgb = body
    if (gold) {
      const top: Rgb = [255, 226, 120]
      const mid: Rgb = [232, 176, 52]
      const bot: Rgb = [176, 118, 22]
      goldBody =
        t < 0.45
          ? mixRgb(top, mid, t / 0.45)
          : mixRgb(mid, bot, (t - 0.45) / 0.55)
    }
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const p = i * 4
      const m = mask[i]!
      const sh = Math.max(0, shiftedShadow[i]! - m) * shadowA
      over(out, p, shadow, sh)

      const ring = Math.max(0, dilated[i]! - m)
      over(out, p, stroke, ring)

      if (m > 0) {
        let fill = gold ? goldBody : body
        if (gold) {
          const band = Math.exp(-((x * 0.6 + y - height * 0.55) ** 2) / (2 * 16 * 16))
          fill = mixRgb(fill, [255, 246, 200], 0.35 * band)
        }
        over(out, p, fill, m)
      }

      const hatch = y % metrics.hatchPeriod < Math.max(1, Math.floor(metrics.hatchPeriod / 4)) ? 1 : 0
      mixInto(out, p, hatchCol, hatch * inner[i]! * hatchOn)

      mixInto(out, p, inline, inlineShifted[i]! * m * 0.85)
    }
  }
  return out
}
