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

// Edge scatter keeps the swap amounts and fortune copy in a clear center column.
const GOLD_LEAF_FIELD: GoldLeafSpot[] = [
  { x: 124, y: 176, size: 142, rot: -0.58, alpha: 0.46 },
  { x: 780, y: 192, size: 154, rot: 0.64, alpha: 0.44 },
  { x: 96, y: 348, size: 80, rot: -1.18, alpha: 0.32 },
  { x: 814, y: 382, size: 84, rot: 1.22, alpha: 0.32 },
  { x: 108, y: 538, size: 118, rot: 0.92, alpha: 0.36 },
  { x: 800, y: 578, size: 124, rot: -0.88, alpha: 0.36 },
  { x: 142, y: 868, size: 130, rot: -0.34, alpha: 0.38 },
  { x: 766, y: 908, size: 142, rot: 0.42, alpha: 0.4 },
  { x: 118, y: 1138, size: 78, rot: 1.08, alpha: 0.28 },
  { x: 786, y: 1144, size: 82, rot: -1.02, alpha: 0.28 },
  { x: 312, y: 112, size: 62, rot: 0.22, alpha: 0.24 },
  { x: 596, y: 118, size: 58, rot: -0.28, alpha: 0.22 }
]

function serratedLeaflet(ctx: CanvasRenderingContext2D, length: number, width: number) {
  const teeth = 11
  ctx.beginPath()
  ctx.moveTo(0, 0)
  for (let i = 1; i <= teeth; i++) {
    const t = i / (teeth + 1)
    const y = -length * t
    const envelope = Math.sin(Math.PI * Math.pow(t, 0.82))
    const jag = i % 2 === 0 ? 0.62 : 1
    ctx.lineTo(width * envelope * jag, y)
  }
  ctx.lineTo(0, -length)
  for (let i = teeth; i >= 1; i--) {
    const t = i / (teeth + 1)
    const y = -length * t
    const envelope = Math.sin(Math.PI * Math.pow(t, 0.82))
    const jag = i % 2 === 0 ? 0.62 : 1
    ctx.lineTo(-width * envelope * jag, y)
  }
  ctx.closePath()
}

function drawLeaf(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, palette: LeafPalette) {
  ctx.save()
  ctx.translate(cx, cy + size * 0.1)
  const blades = [
    { angle: 0, length: size * 1.02, width: size * 0.155 },
    { angle: -0.42, length: size * 0.88, width: size * 0.14 },
    { angle: 0.42, length: size * 0.88, width: size * 0.14 },
    { angle: -0.86, length: size * 0.68, width: size * 0.12 },
    { angle: 0.86, length: size * 0.68, width: size * 0.12 },
    { angle: -1.28, length: size * 0.46, width: size * 0.1 },
    { angle: 1.28, length: size * 0.46, width: size * 0.1 }
  ]
  for (const blade of blades) {
    ctx.save()
    ctx.rotate(blade.angle)
    const fill = ctx.createLinearGradient(0, 0, 0, -blade.length)
    fill.addColorStop(0, palette.root)
    fill.addColorStop(0.5, palette.mid)
    fill.addColorStop(1, palette.tip)
    ctx.fillStyle = fill
    serratedLeaflet(ctx, blade.length, blade.width)
    ctx.fill()
    ctx.strokeStyle = palette.vein
    ctx.lineWidth = Math.max(1.4, size * 0.01)
    ctx.beginPath()
    ctx.moveTo(0, -blade.length * 0.08)
    ctx.lineTo(0, -blade.length * 0.88)
    ctx.stroke()
    ctx.restore()
  }
  ctx.strokeStyle = palette.stem
  ctx.lineWidth = Math.max(3, size * 0.035)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, size * 0.02)
  ctx.quadraticCurveTo(size * 0.02, size * 0.16, 0, size * 0.28)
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
  ctx.beginPath()
  ctx.rect(36, 36, width - 72, height - 72)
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
