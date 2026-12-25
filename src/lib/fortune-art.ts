// Canvas drawings for fortune cards. Paths stay in this file so export never
// waits on an image fetch and never taints the canvas.

const MONERO_TOP =
  'M37.999,1.098C17.622,1.098,1.096,17.622,1.096,38c0,4.073,0.66,7.991,1.879,11.656h11.037V18.607l23.987,23.987l23.987-23.987v31.049h11.037c1.22-3.665,1.88-7.583,1.88-11.656C74.903,17.622,58.378,1.098,37.999,1.098z'
const MONERO_BOTTOM =
  'M32.484,48.109L22.016,37.641v19.537h-4.002h-4.001H6.466c6.478,10.629,18.178,17.725,31.533,17.725s25.056-7.098,31.533-17.726h-7.547h-7.158h-0.845V37.641L43.514,48.109l-5.515,5.515L32.484,48.109z'

type LeafPalette = {
  root: string
  mid: string
  tip: string
  vein: string
  stem: string
}

const GREEN_LEAF: LeafPalette = {
  root: '#176b2c',
  mid: '#34c24d',
  tip: '#c8f58a',
  vein: 'rgba(232, 255, 196, 0.7)',
  stem: '#c4a24a'
}

const GOLD_LEAF: LeafPalette = {
  root: '#a56a10',
  mid: '#e0b03c',
  tip: '#ffe9a4',
  vein: 'rgba(255, 246, 210, 0.86)',
  stem: '#d4ae52'
}

type GoldLeafSpot = {
  x: number
  y: number
  size: number
  rot: number
  alpha: number
}

// Corner and side scatter keeps the mascot, swap amounts, and fortune copy clear.
const GOLD_LEAF_FIELD: GoldLeafSpot[] = [
  { x: 138, y: 168, size: 108, rot: -0.46, alpha: 0.44 },
  { x: 762, y: 174, size: 112, rot: 0.5, alpha: 0.42 },
  { x: 108, y: 328, size: 70, rot: -1.02, alpha: 0.3 },
  { x: 792, y: 338, size: 72, rot: 1.08, alpha: 0.3 },
  { x: 116, y: 528, size: 92, rot: 0.78, alpha: 0.34 },
  { x: 784, y: 552, size: 96, rot: -0.74, alpha: 0.34 },
  { x: 128, y: 948, size: 90, rot: -0.32, alpha: 0.34 },
  { x: 772, y: 962, size: 94, rot: 0.36, alpha: 0.36 },
  { x: 126, y: 1104, size: 62, rot: 0.92, alpha: 0.26 },
  { x: 774, y: 1108, size: 64, rot: -0.86, alpha: 0.26 },
  { x: 286, y: 126, size: 46, rot: 0.2, alpha: 0.2 },
  { x: 614, y: 130, size: 44, rot: -0.24, alpha: 0.18 }
]

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

// Cannabis leaflets are lanceolate: a narrow petiolule, widest near the lower third, pointed tip.
function lanceolateHalfWidth(t: number) {
  if (t <= 0 || t >= 1) return 0
  return Math.pow(t, 0.4) * Math.pow(1 - t, 0.7) * 2.25
}

function serratedLanceLeaflet(ctx: CanvasRenderingContext2D, length: number, halfWidth: number) {
  const teeth = Math.max(9, Math.round(length / 8.5))
  const petiole = length * 0.055
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(halfWidth * 0.07, -petiole)
  for (let i = 1; i <= teeth; i++) {
    const t = i / (teeth + 1)
    const y = -petiole - (length - petiole) * t
    const envelope = lanceolateHalfWidth(t)
    const valley = i % 2 === 0
    const w = halfWidth * envelope * (valley ? 0.87 : 1)
    ctx.lineTo(w, valley ? y + length * 0.01 : y)
  }
  ctx.lineTo(0, -length)
  for (let i = teeth; i >= 1; i--) {
    const t = i / (teeth + 1)
    const y = -petiole - (length - petiole) * t
    const envelope = lanceolateHalfWidth(t)
    const valley = i % 2 === 0
    const w = halfWidth * envelope * (valley ? 0.87 : 1)
    ctx.lineTo(-w, valley ? y + length * 0.01 : y)
  }
  ctx.lineTo(-halfWidth * 0.07, -petiole)
  ctx.closePath()
}

function drawLeaf(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, palette: LeafPalette) {
  ctx.save()
  ctx.translate(cx, cy + size * 0.08)
  // Seven palmate leaflets: center, ±39°, ±76°, ±115°, each with a slender lance blade.
  const blades = [
    { angle: 0, length: size * 1.0, width: size * 0.118 },
    { angle: -0.68, length: size * 0.86, width: size * 0.108 },
    { angle: 0.68, length: size * 0.86, width: size * 0.108 },
    { angle: -1.33, length: size * 0.66, width: size * 0.096 },
    { angle: 1.33, length: size * 0.66, width: size * 0.096 },
    { angle: -2.01, length: size * 0.44, width: size * 0.082 },
    { angle: 2.01, length: size * 0.44, width: size * 0.082 }
  ]
  const order = [5, 6, 3, 4, 1, 2, 0]
  for (const index of order) {
    const blade = blades[index]
    if (!blade) continue
    ctx.save()
    ctx.rotate(blade.angle)
    const fill = ctx.createLinearGradient(0, 0, 0, -blade.length)
    fill.addColorStop(0, palette.root)
    fill.addColorStop(0.42, palette.mid)
    fill.addColorStop(1, palette.tip)
    ctx.fillStyle = fill
    serratedLanceLeaflet(ctx, blade.length, blade.width)
    ctx.fill()
    const leafletAlpha = ctx.globalAlpha
    ctx.strokeStyle = palette.root
    ctx.globalAlpha = leafletAlpha * 0.55
    ctx.lineWidth = Math.max(0.8, size * 0.007)
    ctx.stroke()
    ctx.globalAlpha = leafletAlpha
    ctx.strokeStyle = palette.vein
    ctx.lineWidth = Math.max(1.1, size * 0.011)
    ctx.beginPath()
    ctx.moveTo(0, -blade.length * 0.1)
    ctx.lineTo(0, -blade.length * 0.9)
    ctx.stroke()
    ctx.restore()
  }
  ctx.strokeStyle = palette.stem
  ctx.lineWidth = Math.max(2.4, size * 0.03)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, size * 0.01)
  ctx.quadraticCurveTo(size * 0.016, size * 0.14, 0, size * 0.26)
  ctx.stroke()
  ctx.restore()
}

export function drawCannabisLeaf(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  drawLeaf(ctx, cx, cy, size, GREEN_LEAF)
}

export function drawGoldCannabisLeaf(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  drawLeaf(ctx, cx, cy, size, GOLD_LEAF)
}

export function drawGoldLeafField(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: 'cannabis' | 'tor' | 'monero'
) {
  const strength = theme === 'cannabis' ? 1 : 0.62
  ctx.save()
  // Keep every leaflet inside the inner rounded gold frame.
  roundRectPath(ctx, 50, 50, width - 100, height - 100, 20)
  ctx.clip()
  for (const leaf of GOLD_LEAF_FIELD) {
    ctx.save()
    ctx.globalAlpha = leaf.alpha * strength
    ctx.translate(leaf.x, leaf.y)
    ctx.rotate(leaf.rot)
    drawGoldCannabisLeaf(ctx, 0, 0, leaf.size)
    ctx.restore()
  }
  ctx.restore()
}

export function drawTorOnion(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, compact = false) {
  ctx.save()
  ctx.translate(cx, cy)
  if (!compact) {
    ctx.strokeStyle = 'rgba(168, 120, 210, 0.28)'
    ctx.lineWidth = 2
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath()
      ctx.moveTo(-size * 1.15, i * size * 0.22)
      ctx.lineTo(-size * 0.55, i * size * 0.22)
      ctx.lineTo(-size * 0.55, i * size * 0.22 + size * 0.1)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(size * 1.15, i * size * 0.22)
      ctx.lineTo(size * 0.55, i * size * 0.22)
      ctx.lineTo(size * 0.55, i * size * 0.22 - size * 0.1)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(212, 194, 228, 0.7)'
    for (const [x, y] of [
      [-size * 1.15, -size * 0.44],
      [-size * 1.15, 0],
      [-size * 1.15, size * 0.44],
      [size * 1.15, -size * 0.44],
      [size * 1.15, 0],
      [size * 1.15, size * 0.44]
    ] as const) {
      ctx.beginPath()
      ctx.arc(x, y, 4, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const bulb = ctx.createRadialGradient(-size * 0.12, -size * 0.08, size * 0.08, 0, size * 0.04, size * 0.62)
  bulb.addColorStop(0, '#c9a6e0')
  bulb.addColorStop(0.45, '#7e4798')
  bulb.addColorStop(1, '#4a2460')
  ctx.fillStyle = bulb
  ctx.beginPath()
  ctx.moveTo(0, -size * 0.78)
  ctx.bezierCurveTo(size * 0.16, -size * 0.7, size * 0.22, -size * 0.52, size * 0.2, -size * 0.38)
  ctx.bezierCurveTo(size * 0.52, -size * 0.28, size * 0.62, size * 0.12, size * 0.42, size * 0.42)
  ctx.bezierCurveTo(size * 0.24, size * 0.66, -size * 0.24, size * 0.66, -size * 0.42, size * 0.42)
  ctx.bezierCurveTo(-size * 0.62, size * 0.12, -size * 0.52, -size * 0.28, -size * 0.2, -size * 0.38)
  ctx.bezierCurveTo(-size * 0.22, -size * 0.52, -size * 0.16, -size * 0.7, 0, -size * 0.78)
  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = '#f5f8de'
  ctx.lineWidth = Math.max(2.2, size * 0.028)
  for (const scale of [0.72, 0.5, 0.28]) {
    ctx.beginPath()
    ctx.ellipse(0, size * 0.08, size * 0.42 * scale, size * 0.5 * scale, 0, 0.2, Math.PI - 0.2)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(0, -size * 0.72)
  ctx.quadraticCurveTo(size * 0.03, -size * 0.08, 0, size * 0.52)
  ctx.stroke()

  ctx.fillStyle = '#68b044'
  ctx.beginPath()
  ctx.moveTo(-size * 0.02, -size * 0.74)
  ctx.quadraticCurveTo(-size * 0.28, -size * 1.02, -size * 0.5, -size * 0.78)
  ctx.quadraticCurveTo(-size * 0.22, -size * 0.8, -size * 0.04, -size * 0.62)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(size * 0.02, -size * 0.74)
  ctx.quadraticCurveTo(size * 0.3, -size * 1.04, size * 0.52, -size * 0.8)
  ctx.quadraticCurveTo(size * 0.22, -size * 0.82, size * 0.04, -size * 0.62)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

export function drawMoneroMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.save()
  ctx.translate(cx - size / 2, cy - size / 2)
  ctx.scale(size / 76, size / 76)
  ctx.beginPath()
  ctx.arc(38, 38, 36.919, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.fillStyle = '#f26822'
  ctx.fill(new Path2D(MONERO_TOP))
  ctx.fillStyle = '#4d4d4d'
  ctx.fill(new Path2D(MONERO_BOTTOM))
  ctx.restore()
}
