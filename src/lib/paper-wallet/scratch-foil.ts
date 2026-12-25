import { BILL_HEIGHT, BILL_WIDTH, SPEND_PANEL, VIEW_PANEL } from '@/lib/paper-wallet/bill-layout'

export type FoilPanel = { id: string; left: number; top: number; right: number; bottom: number }

export const FOIL_PANELS: FoilPanel[] = [
  { id: 'seed', left: 176, top: 216, right: 1924, bottom: 524 },
  { id: 'spend', left: SPEND_PANEL.left, top: SPEND_PANEL.top, right: SPEND_PANEL.right, bottom: SPEND_PANEL.bottom },
  { id: 'view', left: VIEW_PANEL.left, top: VIEW_PANEL.top, right: VIEW_PANEL.right, bottom: VIEW_PANEL.bottom }
]

export const FOIL_LABEL = 'SCRATCH TO REVEAL · TAMPER-EVIDENT FOIL'

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function paintPanelFoil(ctx: CanvasRenderingContext2D, panel: FoilPanel) {
  const w = panel.right - panel.left
  const h = panel.bottom - panel.top
  ctx.save()
  roundRect(ctx, panel.left, panel.top, w, h, 10)
  ctx.clip()

  const metal = ctx.createLinearGradient(panel.left, panel.top, panel.right, panel.bottom)
  metal.addColorStop(0, '#d9dde3')
  metal.addColorStop(0.18, '#f4f1e4')
  metal.addColorStop(0.36, '#b7c0c8')
  metal.addColorStop(0.52, '#efe6c4')
  metal.addColorStop(0.7, '#c5ccd3')
  metal.addColorStop(0.86, '#f7f3e6')
  metal.addColorStop(1, '#aeb6be')
  ctx.fillStyle = metal
  ctx.fillRect(panel.left, panel.top, w, h)

  const holo = ctx.createLinearGradient(panel.left, panel.bottom, panel.right, panel.top)
  holo.addColorStop(0, 'rgba(255, 120, 180, 0.16)')
  holo.addColorStop(0.25, 'rgba(120, 220, 255, 0.18)')
  holo.addColorStop(0.5, 'rgba(255, 220, 90, 0.16)')
  holo.addColorStop(0.75, 'rgba(160, 120, 255, 0.16)')
  holo.addColorStop(1, 'rgba(120, 255, 190, 0.14)')
  ctx.fillStyle = holo
  ctx.fillRect(panel.left, panel.top, w, h)

  ctx.strokeStyle = 'rgba(70, 78, 88, 0.22)'
  ctx.lineWidth = 0.7
  for (let x = panel.left - h; x < panel.right + h; x += 5) {
    ctx.beginPath()
    ctx.moveTo(x, panel.top)
    ctx.lineTo(x + h, panel.bottom)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'
  for (let y = panel.top; y < panel.bottom; y += 3) {
    ctx.beginPath()
    ctx.moveTo(panel.left, y)
    ctx.lineTo(panel.right, y + 0.4)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(55, 48, 28, 0.55)'
  ctx.font = '700 13px "PaperCinzel", "Times New Roman", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(FOIL_LABEL, (panel.left + panel.right) / 2 + 0.6, (panel.top + panel.bottom) / 2 + 0.7)
  ctx.fillStyle = 'rgba(255, 252, 240, 0.82)'
  ctx.fillText(FOIL_LABEL, (panel.left + panel.right) / 2, (panel.top + panel.bottom) / 2)

  ctx.restore()

  ctx.save()
  ctx.strokeStyle = 'rgba(90, 78, 42, 0.7)'
  ctx.lineWidth = 2
  roundRect(ctx, panel.left, panel.top, w, h, 10)
  ctx.stroke()
  ctx.restore()
}

export function paintScratchFoil(canvas: HTMLCanvasElement) {
  canvas.width = BILL_WIDTH
  canvas.height = BILL_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, BILL_WIDTH, BILL_HEIGHT)
  for (const panel of FOIL_PANELS) paintPanelFoil(ctx, panel)
}

export function scratchFoilAt(canvas: HTMLCanvasElement, x: number, y: number, radius = 28) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  const brush = ctx.createRadialGradient(x, y, radius * 0.15, x, y, radius)
  brush.addColorStop(0, 'rgba(0,0,0,1)')
  brush.addColorStop(0.72, 'rgba(0,0,0,0.88)')
  brush.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = brush
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function scratchFoilStroke(canvas: HTMLCanvasElement, from: { x: number; y: number } | null, to: { x: number; y: number }, radius = 28) {
  if (!from) {
    scratchFoilAt(canvas, to.x, to.y, radius)
    return
  }
  const dx = to.x - from.x
  const dy = to.y - from.y
  const dist = Math.hypot(dx, dy)
  const steps = Math.max(1, Math.ceil(dist / (radius * 0.35)))
  for (let i = 1; i <= steps; i++) {
    scratchFoilAt(canvas, from.x + (dx * i) / steps, from.y + (dy * i) / steps, radius)
  }
}

export function foilPoint(canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect()
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height
  }
}

export function foilScratchedRatio(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return 0
  let total = 0
  let cleared = 0
  for (const panel of FOIL_PANELS) {
    const w = panel.right - panel.left
    const h = panel.bottom - panel.top
    const data = ctx.getImageData(panel.left, panel.top, w, h).data
    for (let i = 3; i < data.length; i += 16) {
      total += 1
      if (data[i]! < 40) cleared += 1
    }
  }
  return total ? cleared / total : 0
}

export function foilStatusLabel(ratio: number): string {
  if (ratio <= 0.01) return 'Scratch Foil: sealed'
  if (ratio >= 0.98) return 'Scratch Foil: revealed'
  return `Scratch Foil: ${Math.round(ratio * 100)}% scratched`
}
