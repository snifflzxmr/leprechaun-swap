// US Mint / Bureau of Engraving & Printing style banknote renderer.
// Shared by the Next.js studio and the standalone offline HTML.

export const BILL_WIDTH = 2400
export const BILL_HEIGHT = 1020
export const SHEET_GAP = 90

const SERIF = '"Times New Roman", "Liberation Serif", "Noto Serif", Georgia, serif'
const SANS = '"Liberation Sans", "Noto Sans", ui-sans-serif, sans-serif'
const MONO = 'ui-monospace, "Liberation Mono", SFMono-Regular, Menlo, monospace'

const PALETTES = {
  classic: {
    paper: '#f3ead2',
    paperDeep: '#e4d3a8',
    ink: '#1a2a1c',
    muted: '#3d5340',
    accent: '#1f4d32',
    foil: '#8a6a22',
    seal: '#1b5a38',
    serial: '#1b5a38',
    ribbon: '#4d6f96',
    fiberRed: '#b4232c',
    fiberBlue: '#1f4f8a',
    qrDark: '#142016',
    lightPaper: true
  },
  leprechaun: {
    paper: '#0c2a1b',
    paperDeep: '#07180f',
    ink: '#f3e2ae',
    muted: '#cbb87a',
    accent: '#d4af37',
    foil: '#f0d57a',
    seal: '#d4af37',
    serial: '#f0d57a',
    ribbon: '#c9a227',
    fiberRed: '#c45a3a',
    fiberBlue: '#d4af37',
    qrDark: '#07140e',
    lightPaper: false
  },
  obsidian: {
    paper: '#161616',
    paperDeep: '#0a0a0a',
    ink: '#ece7df',
    muted: '#b7aea4',
    accent: '#ff6600',
    foil: '#d9d3c9',
    seal: '#ff6600',
    serial: '#ffb078',
    ribbon: '#ff6600',
    fiberRed: '#ff6600',
    fiberBlue: '#9aa3ad',
    qrDark: '#111111',
    lightPaper: false
  },
  tor: {
    paper: '#1a1230',
    paperDeep: '#0d091c',
    ink: '#efe8ff',
    muted: '#b7a8d9',
    accent: '#c9b6ff',
    foil: '#e4d8ff',
    seal: '#7e4798',
    serial: '#d4c4ff',
    ribbon: '#9b7bff',
    fiberRed: '#7e4798',
    fiberBlue: '#c9b6ff',
    qrDark: '#120e24',
    lightPaper: false
  }
}

// Official Monero symbol paths from the Monero Project branding pack.
const MONERO_ORANGE =
  'm 37.3,0.35329395 c -20.377,0 -36.903,16.524 -36.903,36.902 0,4.074 0.66,7.992 1.88,11.657 l 11.036,0 0,-31.049 23.987,23.987 23.987,-23.987 0,31.049 11.037,0 c 1.22,-3.665 1.88,-7.583 1.88,-11.657 0,-20.378 -16.526,-36.902 -36.904,-36.902'
const MONERO_GRAY =
  'm 21.3164,36.895994 0,19.537 -15.55,0 c 6.478,10.628 18.178,17.726 31.533,17.726 13.355,0 25.056,-7.098 31.533,-17.726 l -15.549,0 0,-19.537 -15.984,15.984 z'

// Official Tor onion paths from Tor Project Onion_Color.svg, viewBox 0 0 69.9 107.3.
const TOR_PATHS = [
  {
    fill: '#68B044',
    d: 'M132.1,72l-2.9,11.3c4-8,10.5-14,17.8-19.3c-5.4,6.3-10.3,12.5-13.3,18.8c5.1-7.1,11.9-11.1,19.6-13.7C143.2,78.2,135,88,128.9,97.8l-4.9-2.1C124.8,87.8,127.8,79.8,132.1,72L132.1,72z',
    ox: -92,
    oy: -63.999774
  },
  {
    fill: '#F5F8DE',
    d: 'M119,93.6l9.4,3.9c0,2.4-0.2,9.6,1.3,11.8c15.6,20,12.9,60.2-3.2,61.2c-24.5,0-33.8-16.6-33.8-31.9c0-14,16.7-23.2,26.7-31.5C121.9,104.8,121.5,99.9,119,93.6L119,93.6z',
    ox: -92,
    oy: -63.999774
  },
  {
    fill: '#7E4798',
    d: 'M128.4,97.3l3.4,1.7c-0.3,2.2,0.2,7.1,2.4,8.4c9.8,6.1,19.1,12.8,22.8,19.4c13,23.5-9.1,45.2-28.2,43.1c10.4-7.7,13.4-23.5,9.5-40.7c-1.6-6.7-4-12.8-8.4-19.7C127.9,106.2,128.5,102,128.4,97.3L128.4,97.3z',
    ox: -92,
    oy: -63.999774
  },
  {
    fill: '#010101',
    d: 'M124.6,108.5c-0.7,3.6-1.5,10.2-4.7,12.7c-1.3,1-2.7,1.9-4.1,2.9c-5.7,3.9-11.4,7.5-14,16.9c-0.6,2-0.1,4.1,0.4,6.1c1.4,5.7,5.5,11.9,8.6,15.5c0,0.2,0.6,0.6,0.6,0.7c2.6,3.1,3.4,4,13.3,6.2l-0.2,1.1c-5.9-1.6-10.9-3-14-6.6c0-0.1-0.6-0.6-0.6-0.6c-3.3-3.8-7.4-10.1-8.9-16.1c-0.6-2.4-1-4.2-0.4-6.7c2.7-9.7,8.6-13.5,14.5-17.5c1.3-0.9,2.9-1.7,4.2-2.7C121.9,118.5,123.3,113,124.6,108.5L124.6,108.5z',
    ox: -92,
    oy: -63.999774
  },
  {
    fill: '#010101',
    d: 'M127.1,123.7c0.1,4.1-0.3,6.2,0.7,9.1c0.6,1.7,2.8,4.1,3.4,6.4c0.9,3.1,1.8,6.5,1.7,8.6c0,2.4-0.1,6.8-1.2,11.6c-0.8,3.9-2.6,7.3-5.6,9.2c-3.1-0.6-6.8-1.7-8.9-3.6c-4.2-3.6-7.9-9.7-8.4-15.1c-0.4-4.4,3.6-10.8,9.3-14c4.8-2.8,5.9-5.9,6.9-11c-1.4,4.4-2.8,8.2-7.4,10.5c-6.7,3.5-10.1,9.3-9.8,14.9c0.5,7.1,3.3,12,9,15.9c2.4,1.7,6.8,3.4,9.6,3.9v-0.4c2.1-0.4,4.8-3.8,6.2-8.5c1.2-4.2,1.7-9.6,1.6-13c-0.1-2-1-6.3-2.5-10.2c-0.9-2.1-2.2-4.3-3.1-5.8C127.6,130.8,127.6,127.5,127.1,123.7z',
    ox: -92,
    oy: -63.999774
  },
  {
    fill: '#010101',
    d: 'M126.4,140c0.1,2.8,1.2,6.3,1.7,10c0.4,2.7,0.2,5.4,0.1,7.8c-0.1,2.8-1,7.7-2.2,10.1c-1.2-0.5-1.6-1.2-2.4-2.2c-1-1.3-1.6-2.7-2.2-4.3c-0.5-1.2-1-2.6-1.3-4.1c-0.3-2.4-0.2-6.1,2.5-9.9c2.1-3,2.5-3.2,3.2-6.7c-1,3.1-1.7,3.4-3.9,6c-2.5,2.9-2.9,7.1-2.9,10.5c0,1.4,0.6,3,1.1,4.5c0.6,1.6,1.2,3.2,2,4.4c1.3,1.9,3,3,3.8,3.2c0,0,0,0,0,0c0,0,0,0,0.1,0v-0.1c1.5-1.7,2.5-3.4,2.8-5.1c0.4-2.1,0.5-4.1,0.7-6.6c0.2-2.1,0.1-4.8-0.5-7.7C128.3,146.1,127,142.5,126.4,140L126.4,140z',
    ox: -92,
    oy: -63.999774
  },
  {
    fill: '#010101',
    d: 'M126.9,105.1c0.1,4.1,0.4,11.8,1.5,14.8c0.3,1,3.2,5.5,5.3,11c1.4,3.8,1.7,7.3,2,8.3c1,4.5-0.2,12.1-1.8,19.3c-0.8,3.9-3.5,8.7-6.6,10.6l-0.6,1.1c1.7-0.1,6-4.3,7.5-9.5c2.5-8.9,3.6-13,2.4-22.8c-0.2-1-0.6-4.2-2.1-7.7c-2.2-5.3-5.4-10.4-5.8-11.4C128,117.3,127.1,110.1,126.9,105.1L126.9,105.1z',
    ox: -92,
    oy: -63.999774
  },
  {
    fill: '#010101',
    d: 'M128.4,97.7c-0.2,4.2-0.3,7.6,0.5,10.7c0.9,3.4,5.3,8.3,7.1,14c3.5,10.8,2.6,24.9,0.1,35.9c-1,3.9-5.5,9.5-10,11.3l3.3,0.8c1.8-0.1,6.5-4.4,8.3-9.4c2.9-7.8,3.5-17.2,2.3-27c-0.1-1-1.7-9.4-3.2-13c-2.1-5.3-5.5-9-6.7-12.3c-0.9-2.4-1.3-9-0.7-10.4L128.4,97.7z',
    ox: -92,
    oy: -63.999774
  },
  {
    fill: '#010101',
    d: 'M59.9,54.5c-3.4-3.1-7.7-5.6-12.1-8.1c-2-1.1-8.1-5.9-6-12.7l-15.5-6.3l-1,0.8c5.2,9.3,2.5,14.2-0.1,15.9C20,47.6,12.5,52.1,8.7,56c-7.2,7.4-9.3,14.4-8.6,23.7c0.7,11.9,9.4,21.8,20.9,25.7c5.1,1.7,9.8,1.9,15,1.9c8.4,0,17-2.2,23.3-7.5c6.7-5.5,10.6-13.9,10.6-22.5C69.9,68.6,66.3,60.3,59.9,54.5z M57.6,97.9c-5.7,4.8-16.2,8-21.6,7.8c-6.1-0.3-12.1-1.3-17.4-3.9C9.3,97.3,3.1,87.6,2.7,79.7C1.9,63.6,9.6,58.9,16.8,53c4-3.3,9.6-4.9,12.8-10.8c0.6-1.3,1-4.1,0.2-7.1c-0.3-1-1.8-4.6-2.4-5.4L39,34.9c-1.4,5.3,2.9,10.9,6.4,12.8c3.5,2,9.1,5.7,12.5,8.8c5.9,5.3,9.1,12.8,9.1,20.8C67.1,85.1,63.7,92.8,57.6,97.9z',
    ox: 0,
    oy: 0
  }
]

const paperCache = new Map()

function hexToRgb(hex) {
  const value = String(hex || '#000000').replace('#', '')
  const full = value.length === 3 ? value.split('').map(ch => ch + ch).join('') : value
  const n = Number.parseInt(full, 16)
  if (!Number.isFinite(n)) return [0, 0, 0]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r},${g},${b},${alpha})`
}

function mix(a, b, t) {
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  return `rgb(${Math.round(ar + (br - ar) * t)},${Math.round(ag + (bg - ag) * t)},${Math.round(ab + (bb - ab) * t)})`
}

function clamp(n) {
  return Math.max(0, Math.min(255, n))
}

function hashSeed(text) {
  let h = 2166136261
  const s = String(text || 'unissued')
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function paletteFor(design) {
  const base = PALETTES[design.theme] || PALETTES.classic
  return {
    ...base,
    paper: design.primary || base.paper,
    accent: design.accent || base.accent
  }
}

function denomNumeral(denomination) {
  const raw = String(denomination || '').trim()
  if (!raw) return '1'
  if (raw.toUpperCase() === 'VAULT') return 'V'
  const match = raw.match(/[0-9]+(?:\.[0-9]+)?/)
  return match ? match[0] : raw.slice(0, 3).toUpperCase()
}

function denomWords(denomination) {
  const n = denomNumeral(denomination)
  const map = {
    '0.1': 'ONE TENTH',
    '0.5': 'ONE HALF',
    1: 'ONE',
    5: 'FIVE',
    10: 'TEN',
    100: 'ONE HUNDRED',
    V: 'VAULT'
  }
  return map[n] || n
}

function makePath(d) {
  if (typeof Path2D === 'function') return new Path2D(d)
  return null
}

function fillPath(ctx, d, fill) {
  const path = makePath(d)
  if (!path) return
  ctx.fillStyle = fill
  ctx.fill(path)
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawMoneroLogo(ctx, cx, cy, size, variant) {
  ctx.save()
  ctx.translate(cx - size / 2, cy - size / 2)
  ctx.scale(size / 74.203, size / 74.203)
  if (variant === 'foil') {
    ctx.beginPath()
    ctx.arc(37.3, 37.255, 36.9, 0, Math.PI * 2)
    ctx.fillStyle = '#f4efe4'
    ctx.fill()
    fillPath(ctx, MONERO_ORANGE, '#c9a227')
    fillPath(ctx, MONERO_GRAY, '#6b5420')
  } else if (variant === 'engrave') {
    ctx.beginPath()
    ctx.arc(37.3, 37.255, 36.9, 0, Math.PI * 2)
    ctx.fillStyle = '#efe6cc'
    ctx.fill()
    fillPath(ctx, MONERO_ORANGE, '#1f4d32')
    fillPath(ctx, MONERO_GRAY, '#1a2a1c')
  } else {
    ctx.beginPath()
    ctx.arc(37.3, 37.255, 36.9, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    fillPath(ctx, MONERO_ORANGE, '#FF6600')
    fillPath(ctx, MONERO_GRAY, '#4C4C4C')
  }
  ctx.restore()
}

function drawTorLogo(ctx, cx, cy, size, variant) {
  ctx.save()
  const scale = size / 107.3
  ctx.translate(cx - (69.9 * scale) / 2, cy - size / 2)
  ctx.scale(scale, scale)
  for (const part of TOR_PATHS) {
    ctx.save()
    ctx.translate(part.ox, part.oy)
    let fill = part.fill
    if (variant === 'engrave') fill = part.fill === '#F5F8DE' ? '#efe6cc' : part.fill === '#68B044' ? '#1f4d32' : '#1a2a1c'
    if (variant === 'foil') fill = part.fill === '#F5F8DE' ? '#f4efe4' : part.fill === '#68B044' ? '#c9a227' : '#6b5420'
    if (variant === 'purple') fill = part.fill === '#F5F8DE' ? '#efe8ff' : '#7E4798'
    fillPath(ctx, part.d, fill)
    ctx.restore()
  }
  ctx.restore()
}

function drawArcText(ctx, text, cx, cy, radius, side) {
  const chars = Array.from(text)
  if (!chars.length) return
  const widths = chars.map(ch => Math.max(7, ctx.measureText ? ctx.measureText(ch).width + 1.4 : 9))
  const total = widths.reduce((sum, w) => sum + w, 0)
  const span = Math.min(Math.PI * 0.92, total / radius)
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let walked = 0
  for (let i = 0; i < chars.length; i++) {
    const mid = walked + widths[i] / 2
    const t = mid / total
    ctx.save()
    ctx.translate(cx, cy)
    if (side === 'top') {
      const theta = -span / 2 + span * t
      ctx.rotate(theta)
      ctx.fillText(chars[i], 0, -radius)
    } else {
      const theta = span / 2 - span * t
      ctx.rotate(theta)
      ctx.rotate(Math.PI)
      ctx.fillText(chars[i], 0, -radius)
    }
    ctx.restore()
    walked += widths[i]
  }
  ctx.restore()
}

function traceWavyRect(ctx, x, y, w, h, amp, freq) {
  const step = 6
  ctx.moveTo(x, y)
  for (let px = x; px <= x + w; px += step) {
    const t = (px - x) / w
    ctx.lineTo(px, y + Math.sin(t * Math.PI * 2 * freq) * amp)
  }
  for (let py = y; py <= y + h; py += step) {
    const t = (py - y) / h
    ctx.lineTo(x + w + Math.sin(t * Math.PI * 2 * freq) * amp, py)
  }
  for (let px = x + w; px >= x; px -= step) {
    const t = (x + w - px) / w
    ctx.lineTo(px, y + h + Math.sin(t * Math.PI * 2 * freq) * amp)
  }
  for (let py = y + h; py >= y; py -= step) {
    const t = (y + h - py) / h
    ctx.lineTo(x + Math.sin(t * Math.PI * 2 * freq) * amp, py)
  }
  ctx.closePath()
}

function drawAcanthus(ctx, x, y, rot, ink, accent) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.strokeStyle = rgba(ink, 0.85)
  ctx.fillStyle = rgba(accent, 0.18)
  ctx.lineWidth = 1.4
  for (let i = 0; i < 5; i++) {
    ctx.save()
    ctx.rotate(-0.7 + i * 0.32)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(18, -10, 28, -36, 8, -62)
    ctx.bezierCurveTo(22, -40, 34, -18, 16, 4)
    ctx.bezierCurveTo(10, 8, 4, 6, 0, 0)
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(4, -8)
    ctx.quadraticCurveTo(14, -28, 10, -50)
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}

function drawCannabisLeaf(ctx, x, y, scale, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.fillStyle = color
  ctx.strokeStyle = color
  const blades = [-1.15, -0.75, -0.38, 0, 0.38, 0.75, 1.15]
  for (const angle of blades) {
    ctx.save()
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.moveTo(0, 8)
    ctx.bezierCurveTo(10, -18, 8, -62, 0, -92)
    ctx.bezierCurveTo(-8, -62, -10, -18, 0, 8)
    ctx.fill()
    ctx.restore()
  }
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(0, 10)
  ctx.lineTo(0, 42)
  ctx.stroke()
  ctx.restore()
}

function paintPaper(ctx, pal, seedKey) {
  const cacheKey = `${pal.paper}|${pal.paperDeep}|${seedKey}|${pal.lightPaper}`
  const cached = paperCache.get(cacheKey)
  if (cached && typeof ctx.drawImage === 'function') {
    ctx.drawImage(cached, 0, 0)
    return
  }

  ctx.fillStyle = pal.paper
  ctx.fillRect(0, 0, BILL_WIDTH, BILL_HEIGHT)

  if (typeof ctx.getImageData === 'function' && typeof ctx.putImageData === 'function') {
    try {
      const img = ctx.getImageData(0, 0, BILL_WIDTH, BILL_HEIGHT)
      const data = img.data
      const rand = rng(hashSeed(seedKey + pal.paper))
      for (let i = 0; i < data.length; i += 16) {
        const n = (rand() - 0.5) * (pal.lightPaper ? 18 : 14)
        for (let k = 0; k < 16 && i + k + 2 < data.length; k += 4) {
          data[i + k] = clamp(data[i + k] + n)
          data[i + k + 1] = clamp(data[i + k + 1] + n * 0.92)
          data[i + k + 2] = clamp(data[i + k + 2] + n * 0.75)
        }
      }
      ctx.putImageData(img, 0, 0)
    } catch {
      // Some mocked canvases cannot read pixels.
    }
  }

  const vignette = ctx.createRadialGradient
    ? ctx.createRadialGradient(BILL_WIDTH / 2, BILL_HEIGHT / 2, 180, BILL_WIDTH / 2, BILL_HEIGHT / 2, 1280)
    : null
  if (vignette) {
    vignette.addColorStop(0, 'rgba(255,255,255,0)')
    vignette.addColorStop(1, pal.lightPaper ? 'rgba(92,68,28,0.16)' : 'rgba(0,0,0,0.38)')
    ctx.fillStyle = vignette
    ctx.fillRect(0, 0, BILL_WIDTH, BILL_HEIGHT)
  }

  const rand = rng(hashSeed(seedKey + 'fibers'))
  for (let i = 0; i < 160; i++) {
    const x = rand() * BILL_WIDTH
    const y = rand() * BILL_HEIGHT
    const len = 8 + rand() * 18
    const ang = rand() * Math.PI
    ctx.strokeStyle = rgba(rand() > 0.5 ? pal.fiberRed : pal.fiberBlue, pal.lightPaper ? 0.38 : 0.28)
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len)
    ctx.stroke()
  }

  if (typeof document !== 'undefined' && paperCache.size < 12) {
    try {
      const off = document.createElement('canvas')
      off.width = BILL_WIDTH
      off.height = BILL_HEIGHT
      const octx = off.getContext('2d')
      if (octx) {
        octx.drawImage(ctx.canvas, 0, 0)
        paperCache.set(cacheKey, off)
      }
    } catch {
      // Cache is optional.
    }
  }
}

function drawGuillocheField(ctx, design, pal) {
  const density = Math.max(3, Math.min(12, design.density || 8))
  ctx.save()
  ctx.lineWidth = 0.7
  ctx.strokeStyle = rgba(pal.ink, pal.lightPaper ? 0.1 : 0.12)
  if (design.guilloche === 'rose' || design.guilloche === 'sunburst') {
    const cx = BILL_WIDTH / 2
    const cy = BILL_HEIGHT / 2
    const petals = 10 + density
    for (let i = 0; i < petals; i++) {
      ctx.beginPath()
      for (let a = 0; a <= Math.PI * 2 + 0.02; a += 0.025) {
        const r = 240 + 80 * Math.sin(a * (3 + (i % 5))) + i * 7
        const x = cx + Math.cos(a + i * 0.16) * r * 1.7
        const y = cy + Math.sin(a * 1.03 + i * 0.1) * r * 0.7
        if (a === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }
  if (design.guilloche === 'wave' || design.guilloche === 'lattice') {
    const step = Math.max(10, 22 - density)
    for (let y = 70; y < BILL_HEIGHT - 70; y += step) {
      ctx.beginPath()
      for (let x = 70; x < BILL_WIDTH - 70; x += 7) {
        const yy = y + Math.sin(x / (26 + density) + y / 36) * (8 + density * 0.4)
        if (x === 70) ctx.moveTo(x, yy)
        else ctx.lineTo(x, yy)
      }
      ctx.stroke()
    }
  }
  if (design.guilloche === 'lattice' || design.guilloche === 'sunburst') {
    ctx.strokeStyle = rgba(pal.accent, 0.1)
    for (let i = -BILL_HEIGHT; i < BILL_WIDTH; i += 26 - density) {
      ctx.beginPath()
      ctx.moveTo(i, 60)
      ctx.lineTo(i + BILL_HEIGHT, BILL_HEIGHT - 60)
      ctx.stroke()
    }
  }
  ctx.restore()
}

function drawLatheBorder(ctx, pal, micro) {
  ctx.save()
  ctx.strokeStyle = pal.ink
  ctx.lineWidth = 7
  ctx.strokeRect(16, 16, BILL_WIDTH - 32, BILL_HEIGHT - 32)
  ctx.lineWidth = 1.6
  ctx.strokeRect(28, 28, BILL_WIDTH - 56, BILL_HEIGHT - 56)

  for (let i = 0; i < 16; i++) {
    ctx.beginPath()
    ctx.strokeStyle = rgba(i % 2 === 0 ? pal.ink : pal.accent, 0.55 + (i % 3) * 0.08)
    ctx.lineWidth = i === 0 ? 1.8 : 0.65
    traceWavyRect(ctx, 36 + i * 1.7, 36 + i * 1.7, BILL_WIDTH - 72 - i * 3.4, BILL_HEIGHT - 72 - i * 3.4, 3.4 + (i % 4) * 0.4, 18 + (i % 5))
    ctx.stroke()
  }

  drawAcanthus(ctx, 78, 78, 0.2, pal.ink, pal.accent)
  drawAcanthus(ctx, BILL_WIDTH - 78, 78, Math.PI / 2 + 0.2, pal.ink, pal.accent)
  drawAcanthus(ctx, BILL_WIDTH - 78, BILL_HEIGHT - 78, Math.PI + 0.2, pal.ink, pal.accent)
  drawAcanthus(ctx, 78, BILL_HEIGHT - 78, -Math.PI / 2 + 0.2, pal.ink, pal.accent)

  ctx.fillStyle = rgba(pal.ink, 0.72)
  ctx.font = `600 11px ${SANS}`
  ctx.textAlign = 'left'
  const line = `${micro} `.repeat(22)
  ctx.fillText(line, 86, 52)
  ctx.fillText(line, 86, BILL_HEIGHT - 42)
  ctx.restore()
}

function drawRosette(ctx, cx, cy, r, pal) {
  ctx.save()
  ctx.translate(cx, cy)
  for (let i = 0; i < 28; i++) {
    ctx.rotate((Math.PI * 2) / 28)
    ctx.beginPath()
    ctx.strokeStyle = rgba(pal.ink, 0.55)
    ctx.lineWidth = 0.8
    ctx.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2)
  ctx.strokeStyle = pal.accent
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2)
  ctx.strokeStyle = rgba(pal.ink, 0.7)
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

function drawCornerCounters(ctx, pal, numeral) {
  const spots = [
    [128, 128, false],
    [BILL_WIDTH - 128, 128, false],
    [128, BILL_HEIGHT - 128, false],
    [BILL_WIDTH - 128, BILL_HEIGHT - 128, true]
  ]
  for (const [x, y, shift] of spots) {
    drawRosette(ctx, x, y, 68, pal)
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `700 ${numeral.length > 2 ? 46 : 68}px ${SERIF}`
    ctx.fillStyle = rgba('#000000', pal.lightPaper ? 0.22 : 0.45)
    ctx.fillText(numeral, x + 3, y + 4)
    if (shift && ctx.createLinearGradient) {
      const g = ctx.createLinearGradient(x - 40, y - 40, x + 40, y + 40)
      g.addColorStop(0, '#b87333')
      g.addColorStop(0.5, '#d4af37')
      g.addColorStop(1, '#2e8b57')
      ctx.fillStyle = g
    } else {
      ctx.fillStyle = pal.ink
    }
    ctx.fillText(numeral, x, y)
    ctx.restore()
  }
}

function drawRibbon(ctx, pal) {
  const x = 1496
  const w = 48
  const top = 214
  const height = 620
  ctx.save()
  const g = ctx.createLinearGradient ? ctx.createLinearGradient(x, 0, x + w, 0) : null
  if (g) {
    g.addColorStop(0, mix(pal.ribbon, '#000000', 0.35))
    g.addColorStop(0.35, mix(pal.ribbon, '#ffffff', 0.18))
    g.addColorStop(0.7, pal.ribbon)
    g.addColorStop(1, mix(pal.ribbon, '#000000', 0.28))
    ctx.fillStyle = g
  } else ctx.fillStyle = pal.ribbon
  ctx.fillRect(x, top, w, height)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, top, w, height)
  ctx.clip()
  for (let y = top - 20; y < top + height + 20; y += 14) {
    ctx.strokeStyle = rgba('#ffffff', 0.22)
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(x - 4, y)
    ctx.lineTo(x + w + 4, y + 18)
    ctx.stroke()
    ctx.strokeStyle = rgba('#000000', 0.18)
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(x - 4, y + 7)
    ctx.lineTo(x + w + 4, y + 25)
    ctx.stroke()
  }
  ctx.restore()
  ctx.fillStyle = rgba('#ffffff', 0.82)
  ctx.font = `700 10px ${SANS}`
  ctx.textAlign = 'center'
  for (let y = top + 36; y < top + height - 20; y += 72) {
    ctx.fillText(y % 144 < 72 ? 'XMR' : 'ɱ', x + w / 2, y)
  }
  ctx.strokeStyle = rgba('#ffffff', 0.35)
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(x + 3, top)
  ctx.lineTo(x + 3, top + height)
  ctx.stroke()
  ctx.strokeStyle = rgba(pal.ink, 0.5)
  ctx.strokeRect(x, top, w, height)
  ctx.restore()
}

function drawLaurel(ctx, cx, cy, rx, ry, pal) {
  ctx.save()
  ctx.strokeStyle = pal.ink
  ctx.fillStyle = rgba(pal.accent, 0.35)
  ctx.lineWidth = 1.2
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const t = 0.18 + i * 0.07
      const ang = Math.PI / 2 + side * t * Math.PI
      const x = cx + Math.cos(ang) * (rx + 18)
      const y = cy + Math.sin(ang) * (ry + 18)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(ang + side * 0.8)
      ctx.beginPath()
      ctx.ellipse(0, 0, 16, 6, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
  }
  ctx.restore()
}

function drawPortrait(ctx, pal, images, theme) {
  const cx = 1120
  const cy = 448
  const rx = 198
  const ry = 236
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx + 16, ry + 16, 0, 0, Math.PI * 2)
  ctx.fillStyle = pal.lightPaper ? '#efe4c4' : mix(pal.paper, '#ffffff', 0.06)
  ctx.fill()
  ctx.strokeStyle = pal.ink
  ctx.lineWidth = 3
  ctx.stroke()

  ctx.save()
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = pal.lightPaper ? '#e7d7b0' : pal.paperDeep
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2)
  ctx.strokeStyle = rgba(pal.ink, 0.18)
  ctx.lineWidth = 1
  for (let y = cy - ry; y < cy + ry; y += 4) {
    ctx.beginPath()
    ctx.moveTo(cx - rx, y)
    ctx.lineTo(cx + rx, y)
    ctx.stroke()
  }

  const portrait = images.logoMark || images.logo
  if (theme === 'obsidian') {
    drawMoneroLogo(ctx, cx, cy + 6, 250, 'color')
  } else if (theme === 'tor') {
    drawTorLogo(ctx, cx, cy + 4, 280, 'color')
  } else if (portrait) {
    const size = 390
    ctx.drawImage(portrait, cx - size / 2, cy - size / 2 - 8, size, size)
  } else {
    drawMoneroLogo(ctx, cx, cy, 240, pal.lightPaper ? 'engrave' : 'color')
  }
  ctx.restore()

  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.strokeStyle = pal.accent
  ctx.lineWidth = 2.4
  ctx.stroke()
  drawLaurel(ctx, cx, cy, rx, ry, pal)
  ctx.restore()
}

function drawSerratedSeal(ctx, cx, cy, r, pal) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.beginPath()
  const teeth = 48
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2
    const rad = i % 2 === 0 ? r : r - 10
    const x = Math.cos(a) * rad
    const y = Math.sin(a) * rad
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = pal.lightPaper ? rgba(pal.seal, 0.1) : rgba(pal.seal, 0.18)
  ctx.fill()
  ctx.strokeStyle = pal.seal
  ctx.lineWidth = 2.4
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 0, r - 22, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

function drawSeals(ctx, pal) {
  drawSerratedSeal(ctx, 430, 448, 118, pal)
  drawMoneroLogo(ctx, 430, 448, 88, 'color')
  ctx.fillStyle = pal.seal
  ctx.font = `700 11px ${SERIF}`
  drawArcText(ctx, 'MONERO CRYPTOGRAPHIC RESERVE', 430, 448, 100, 'top')
  drawArcText(ctx, 'MAINNET  ·  XMR', 430, 448, 100, 'bottom')

  drawSerratedSeal(ctx, 1978, 448, 118, pal)
  drawTorLogo(ctx, 1978, 444, 108, 'color')
  ctx.fillStyle = pal.seal
  ctx.font = `700 11px ${SERIF}`
  drawArcText(ctx, 'PRIVACY MINT  ·  SERIES 2026', 1978, 448, 100, 'top')
  drawArcText(ctx, 'TOR  ·  ZERO LOGS', 1978, 448, 100, 'bottom')
}

function drawSignature(ctx, x, y, label, pal) {
  ctx.save()
  ctx.strokeStyle = pal.ink
  ctx.lineWidth = 2.4
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.bezierCurveTo(x + 30, y - 22, x + 70, y + 16, x + 110, y - 8)
  ctx.bezierCurveTo(x + 150, y - 28, x + 190, y + 10, x + 240, y - 4)
  ctx.stroke()
  ctx.fillStyle = pal.muted
  ctx.font = `600 13px ${SANS}`
  ctx.textAlign = 'left'
  ctx.fillText(label, x, y + 22)
  ctx.restore()
}

function cartouche(ctx, x, y, w, h, pal) {
  ctx.save()
  ctx.fillStyle = pal.lightPaper ? 'rgba(255,250,236,0.88)' : rgba(pal.paperDeep, 0.82)
  roundRect(ctx, x, y, w, h, 10)
  ctx.fill()
  ctx.strokeStyle = pal.ink
  ctx.lineWidth = 1.6
  ctx.stroke()
  ctx.strokeStyle = rgba(pal.accent, 0.7)
  ctx.lineWidth = 0.8
  roundRect(ctx, x + 5, y + 5, w - 10, h - 10, 8)
  ctx.stroke()
  ctx.restore()
}

function wrapAddress(address) {
  return [address.slice(0, 24), address.slice(24, 48), address.slice(48, 72), address.slice(72)].filter(Boolean)
}

function maskValue(value, masked) {
  if (!masked) return value
  return '•'.repeat(Math.min(48, Math.max(12, value.length)))
}

function plateMarks(serial) {
  const seed = hashSeed(serial)
  const letter = String.fromCharCode(65 + (seed % 8))
  const num = (seed % 90) + 10
  return { left: `${letter}${(seed % 4) + 1}`, right: `FW ${letter}${num}` }
}

function drawHeader(ctx, design, pal, payload, side) {
  ctx.save()
  ctx.fillStyle = pal.serial
  ctx.font = `700 24px ${SANS}`
  ctx.textAlign = 'left'
  ctx.fillText(payload.serial, 268, side === 'back' ? 176 : 196)
  ctx.textAlign = 'right'
  ctx.fillText(payload.serial, side === 'back' ? 1680 : 1768, side === 'back' ? 888 : 868)

  if (side === 'front') {
    const plates = plateMarks(payload.serial)
    ctx.fillStyle = pal.muted
    ctx.font = `700 14px ${SANS}`
    ctx.textAlign = 'left'
    ctx.fillText(plates.left, 268, 220)
    ctx.textAlign = 'right'
    ctx.fillText(plates.right, 2132, 220)
  }

  if (side === 'front') {
    const title = (design.title || 'UNITED PRIVACY RESERVE NOTE').toUpperCase()
    ctx.fillStyle = pal.ink
    ctx.textAlign = 'center'
    ctx.font = `700 40px ${SERIF}`
    ctx.fillText(title, BILL_WIDTH / 2 - 30, 124)
    ctx.font = `600 17px ${SERIF}`
    ctx.fillStyle = pal.muted
    ctx.fillText('SOVEREIGN DIGITAL CASH  ·  PUBLIC & PRIVATE', BILL_WIDTH / 2 - 30, 152)
    ctx.fillStyle = pal.ink
    ctx.font = `700 26px ${SERIF}`
    ctx.fillText(`${denomWords(design.denomination)} MONERO`, BILL_WIDTH / 2 - 30, 184)
  }
  ctx.restore()
}

function drawFront(ctx, design, payload, images, pal, drawQr) {
  drawPortrait(ctx, pal, images, design.theme)
  drawSeals(ctx, pal)
  drawRibbon(ctx, pal)

  if (design.fields.address && payload.address) {
    cartouche(ctx, 230, 692, 1220, 156, pal)
    ctx.fillStyle = pal.muted
    ctx.font = `700 14px ${SANS}`
    ctx.textAlign = 'left'
    ctx.fillText('PUBLIC DEPOSIT ADDRESS', 252, 716)
    ctx.fillStyle = pal.ink
    ctx.font = `700 24px ${MONO}`
    wrapAddress(payload.address).forEach((line, i) => ctx.fillText(line, 252, 746 + i * 24))
  }

  if (design.fields.addressQr && payload.address && drawQr) {
    cartouche(ctx, 1860, 688, 228, 228, pal)
    drawQr(ctx, payload.address, 1880, 704, 188, pal.qrDark, '#ffffff')
    ctx.fillStyle = pal.muted
    ctx.font = `700 12px ${SANS}`
    ctx.textAlign = 'center'
    ctx.fillText('DEPOSIT TO THIS ADDRESS', 1974, 932)
  }

  drawSignature(ctx, 560, 888, 'Secretary of Privacy', pal)
  drawSignature(ctx, 1120, 888, 'Treasurer of Self-Custody', pal)
}

function drawBack(ctx, design, payload, pal, drawQr) {
  const wallet = payload.wallet
  ctx.save()
  ctx.fillStyle = pal.ink
  ctx.textAlign = 'center'
  ctx.font = `700 36px ${SERIF}`
  ctx.fillText((design.motto || 'IN CRYPTOGRAPHY WE TRUST').toUpperCase(), BILL_WIDTH / 2 - 20, 128)
  ctx.fillStyle = pal.muted
  ctx.font = `600 16px ${SERIF}`
  ctx.fillText('VAULT  ·  COLD STORAGE SIDE', BILL_WIDTH / 2 - 20, 156)
  ctx.restore()

  if (design.fields.mnemonic && wallet) {
    cartouche(ctx, 210, 200, 1980, 256, pal)
    ctx.fillStyle = pal.muted
    ctx.font = `700 15px ${SANS}`
    ctx.textAlign = 'left'
    ctx.fillText('25-WORD MONERO SEED  ·  VAULT LEDGER', 232, 224)
    wallet.words.forEach((word, index) => {
      const col = index % 5
      const row = Math.floor(index / 5)
      const x = 232 + col * 384
      const y = 236 + row * 40
      ctx.fillStyle = pal.lightPaper ? 'rgba(255,255,255,0.7)' : rgba(pal.accent, 0.12)
      roundRect(ctx, x, y, 368, 36, 6)
      ctx.fill()
      ctx.strokeStyle = rgba(pal.ink, 0.35)
      ctx.stroke()
      ctx.fillStyle = pal.accent
      ctx.font = `700 14px ${SANS}`
      ctx.textAlign = 'left'
      ctx.fillText(String(index + 1).padStart(2, '0'), x + 12, y + 25)
      ctx.fillStyle = pal.ink
      ctx.font = `700 18px ${SERIF}`
        ctx.fillText(payload.masked ? '••••••' : word, x + 48, y + 24)
    })
  }

  if (design.fields.foldMarks) {
    ctx.save()
    ctx.setLineDash([12, 10])
    ctx.strokeStyle = rgba(pal.accent, 0.75)
    ctx.beginPath()
    ctx.moveTo(90, 472)
    ctx.lineTo(BILL_WIDTH - 90, 472)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = pal.muted
    ctx.font = `700 13px ${SANS}`
    ctx.textAlign = 'center'
    ctx.fillText('FOLD AND SEAL  ·  TAMPER-EVIDENT  ·  KEEP THIS SIDE HIDDEN', BILL_WIDTH / 2, 464)
    ctx.restore()
  }

  if (wallet && design.fields.spendKey) {
    cartouche(ctx, 210, 492, 700, 360, pal)
    ctx.fillStyle = pal.muted
    ctx.font = `700 14px ${SANS}`
    ctx.textAlign = 'left'
    ctx.fillText('PRIVATE SPEND KEY', 232, 520)
    ctx.fillStyle = pal.ink
    ctx.font = `700 18px ${MONO}`
    const spend = maskValue(wallet.privateSpendKey, payload.masked)
    ctx.fillText(spend.slice(0, 32), 232, 548)
    ctx.fillText(spend.slice(32), 232, 572)
    if (design.fields.spendQr && !payload.masked && drawQr) {
      drawQr(ctx, wallet.privateSpendKey, 232, 586, 148, pal.qrDark, '#ffffff')
      ctx.fillStyle = pal.muted
      ctx.font = `700 13px ${SANS}`
      ctx.fillText('Spend Key QR', 396, 666)
    }
  }

  if (wallet && design.fields.viewKey) {
    cartouche(ctx, 930, 492, 700, 360, pal)
    ctx.fillStyle = pal.muted
    ctx.font = `700 14px ${SANS}`
    ctx.textAlign = 'left'
    ctx.fillText('PRIVATE VIEW KEY', 952, 520)
    ctx.fillStyle = pal.ink
    ctx.font = `700 18px ${MONO}`
    const view = maskValue(wallet.privateViewKey, payload.masked)
    ctx.fillText(view.slice(0, 32), 952, 548)
    ctx.fillText(view.slice(32), 952, 572)
    if (design.fields.viewQr && !payload.masked && drawQr) {
      drawQr(ctx, wallet.privateViewKey, 952, 586, 148, pal.qrDark, '#ffffff')
      ctx.fillStyle = pal.muted
      ctx.font = `700 13px ${SANS}`
      ctx.fillText('View Key QR', 1116, 666)
    }
  }

  if (design.fields.restore) {
    cartouche(ctx, 1650, 492, 540, 360, pal)
    ctx.fillStyle = pal.muted
    ctx.font = `700 14px ${SANS}`
    ctx.textAlign = 'left'
    ctx.fillText('RESTORE HEIGHT', 1674, 528)
    ctx.fillStyle = pal.ink
    ctx.font = `700 22px ${SERIF}`
    ctx.fillText(payload.restoreDate, 1674, 566)
    ctx.font = `600 16px ${SANS}`
    ctx.fillText(payload.restoreHeight || 'Scan from genesis', 1674, 600)
    ctx.font = `600 14px ${SANS}`
    ctx.fillStyle = pal.muted
    ctx.fillText('If the height is blank, restore', 1674, 636)
    ctx.fillText('from the first chain block.', 1674, 658)
    drawMoneroLogo(ctx, 1920, 760, 80, 'color')
  }
}

function drawWatermark(ctx, design, images, pal) {
  ctx.save()
  ctx.globalAlpha = pal.lightPaper ? 0.08 : 0.12
  const cx = BILL_WIDTH / 2
  const cy = BILL_HEIGHT / 2
  if (design.watermark === 'leprechaun' && (images.logoMark || images.logo)) {
    const img = images.logoMark || images.logo
    ctx.drawImage(img, cx - 180, cy - 180, 360, 360)
  } else if (design.watermark === 'monero') {
    drawMoneroLogo(ctx, cx, cy, 320, 'color')
  } else if (design.watermark === 'cannabis') {
    drawCannabisLeaf(ctx, cx, cy + 40, 2.6, pal.accent)
  } else if (design.watermark === 'tor') {
    drawTorLogo(ctx, cx, cy, 340, 'color')
  }
  ctx.restore()
}

export function drawBillSide(ctx, side, design, payload, images = {}, drawQr) {
  const pal = paletteFor(design)
  paintPaper(ctx, pal, payload.serial || payload.address || 'unissued')
  drawGuillocheField(ctx, design, pal)
  drawWatermark(ctx, design, images, pal)
  drawLatheBorder(ctx, pal, 'MONERO COLD STORAGE RESERVE · NO KYC · ZERO LOGS · LEPRECHAUNSWAP.IO ·')
  if (design.theme === 'leprechaun') {
    drawCannabisLeaf(ctx, 250, 268, 0.55, rgba(pal.accent, 0.78))
    drawCannabisLeaf(ctx, BILL_WIDTH - 250, 268, 0.55, rgba(pal.accent, 0.78))
    drawCannabisLeaf(ctx, 250, BILL_HEIGHT - 248, 0.55, rgba(pal.accent, 0.78))
    drawCannabisLeaf(ctx, BILL_WIDTH - 250, BILL_HEIGHT - 248, 0.55, rgba(pal.accent, 0.78))
  }
  drawCornerCounters(ctx, pal, denomNumeral(design.denomination))
  drawHeader(ctx, design, pal, payload, side)
  if (side === 'front') drawFront(ctx, design, payload, images, pal, drawQr)
  else drawBack(ctx, design, payload, pal, drawQr)
}

export function drawCombinedSheet(ctx, design, payload, images = {}, drawQr) {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, BILL_WIDTH, BILL_HEIGHT * 2 + SHEET_GAP)
  ctx.save()
  drawBillSide(ctx, 'front', design, payload, images, drawQr)
  ctx.restore()
  ctx.save()
  ctx.translate(0, BILL_HEIGHT + SHEET_GAP)
  drawBillSide(ctx, 'back', design, payload, images, drawQr)
  ctx.restore()

  ctx.strokeStyle = '#111111'
  ctx.setLineDash([8, 8])
  ctx.beginPath()
  ctx.moveTo(40, BILL_HEIGHT + SHEET_GAP / 2)
  ctx.lineTo(BILL_WIDTH - 40, BILL_HEIGHT + SHEET_GAP / 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#111111'
  ctx.font = `600 16px ${SANS}`
  ctx.textAlign = 'center'
  ctx.fillText('CUT / FOLD', BILL_WIDTH / 2, BILL_HEIGHT + SHEET_GAP / 2 - 10)
}

if (typeof globalThis !== 'undefined') {
  globalThis.LeprechaunMint = {
    BILL_WIDTH,
    BILL_HEIGHT,
    SHEET_GAP,
    drawBillSide,
    drawCombinedSheet
  }
}
