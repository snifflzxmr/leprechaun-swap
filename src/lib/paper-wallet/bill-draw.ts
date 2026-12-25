import type { MoneroWallet } from '@/lib/paper-wallet/crypto'
import { drawQr } from '@/lib/paper-wallet/qr'
import { THEME_PRESETS, type BillDesign, type WatermarkId } from '@/lib/paper-wallet/themes'

export const BILL_WIDTH = 2100
export const BILL_HEIGHT = 900
export const SHEET_GAP = 80

export type BillSide = 'front' | 'back'

export type BillPayload = {
  wallet: MoneroWallet | null
  address: string
  restoreDate: string
  restoreHeight: string
  masked: boolean
  serial: string
}

type Images = {
  logo?: CanvasImageSource | null
  cannabis?: CanvasImageSource | null
  monero?: CanvasImageSource | null
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '')
  const full = value.length === 3 ? value.split('').map(ch => ch + ch).join('') : value
  const n = Number.parseInt(full, 16)
  if (!Number.isFinite(n)) return [11, 36, 24]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r},${g},${b},${alpha})`
}

function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a)
  const [br, bg, bb] = hexToRgb(b)
  const r = Math.round(ar + (br - ar) * t)
  const g = Math.round(ag + (bg - ag) * t)
  const bl = Math.round(ab + (bb - ab) * t)
  return `rgb(${r},${g},${bl})`
}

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

function drawGuilloche(
  ctx: CanvasRenderingContext2D,
  design: BillDesign,
  ink: string,
  accent: string,
  width: number,
  height: number
) {
  const density = Math.max(3, Math.min(12, design.density))
  ctx.save()
  ctx.lineWidth = 0.7
  if (design.guilloche === 'rose' || design.guilloche === 'sunburst') {
    const cx = width / 2
    const cy = height / 2
    const petals = 8 + density
    ctx.strokeStyle = rgba(accent, 0.22)
    for (let i = 0; i < petals; i++) {
      ctx.beginPath()
      for (let a = 0; a <= Math.PI * 2 + 0.02; a += 0.02) {
        const r = 210 + 70 * Math.sin(a * (3 + (i % 4))) + i * 6
        const x = cx + Math.cos(a + i * 0.18) * r * 1.55
        const y = cy + Math.sin(a * 1.02 + i * 0.11) * r * 0.72
        if (a === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }
  if (design.guilloche === 'wave' || design.guilloche === 'lattice') {
    ctx.strokeStyle = rgba(ink, 0.16)
    const step = 18 - density
    for (let y = 40; y < height - 40; y += Math.max(8, step)) {
      ctx.beginPath()
      for (let x = 36; x < width - 36; x += 6) {
        const yy = y + Math.sin(x / (28 + density) + y / 40) * (10 + density)
        if (x === 36) ctx.moveTo(x, yy)
        else ctx.lineTo(x, yy)
      }
      ctx.stroke()
    }
  }
  if (design.guilloche === 'lattice' || design.guilloche === 'sunburst') {
    ctx.strokeStyle = rgba(accent, 0.14)
    for (let i = -height; i < width; i += 28 - density) {
      ctx.beginPath()
      ctx.moveTo(i, 30)
      ctx.lineTo(i + height, height - 30)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(i, height - 30)
      ctx.lineTo(i + height, 30)
      ctx.stroke()
    }
  }
  ctx.restore()
}

function drawBorder(ctx: CanvasRenderingContext2D, accent: string, ink: string, width: number, height: number) {
  ctx.save()
  ctx.strokeStyle = accent
  ctx.lineWidth = 10
  roundRect(ctx, 18, 18, width - 36, height - 36, 18)
  ctx.stroke()
  ctx.lineWidth = 2
  ctx.strokeStyle = rgba(ink, 0.7)
  roundRect(ctx, 34, 34, width - 68, height - 68, 12)
  ctx.stroke()
  ctx.strokeStyle = rgba(accent, 0.55)
  for (let i = 0; i < 48; i++) {
    const t = i / 48
    const x = 48 + t * (width - 96)
    ctx.beginPath()
    ctx.moveTo(x, 42)
    ctx.lineTo(x + 10, 54)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x, height - 42)
    ctx.lineTo(x + 10, height - 54)
    ctx.stroke()
  }
  ctx.restore()
}

function drawMedallion(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, accent: string, ink: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = accent
  ctx.fillStyle = rgba(accent, 0.12)
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(0, 0, 62, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(Math.cos(a) * 48, Math.sin(a) * 48)
    ctx.lineTo(Math.cos(a) * 60, Math.sin(a) * 60)
    ctx.stroke()
  }
  ctx.fillStyle = ink
  ctx.font = '700 22px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label.slice(0, 10), 0, 0)
  ctx.restore()
}

function drawCannabisLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, color: string) {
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

function drawOnion(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.strokeStyle = color
  ctx.lineWidth = 3
  for (let i = 0; i < 5; i++) {
    ctx.beginPath()
    ctx.ellipse(0, 8, 18 + i * 10, 28 + i * 12, 0, Math.PI, 0, true)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(0, -34)
  ctx.quadraticCurveTo(10, -58, 0, -70)
  ctx.stroke()
  ctx.restore()
}

function drawMicroprint(ctx: CanvasRenderingContext2D, text: string, ink: string, width: number, y: number) {
  ctx.save()
  ctx.fillStyle = rgba(ink, 0.55)
  ctx.font = '600 11px ui-sans-serif, sans-serif'
  ctx.textAlign = 'left'
  const line = `${text}  `.repeat(18)
  ctx.fillText(line, 56, y)
  ctx.restore()
}

function wrapAddress(address: string): string[] {
  return [address.slice(0, 24), address.slice(24, 48), address.slice(48, 72), address.slice(72)]
}

function maskValue(value: string, masked: boolean): string {
  if (!masked) return value
  return '•'.repeat(Math.min(48, Math.max(12, value.length)))
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  watermark: WatermarkId,
  images: Images,
  accent: string,
  width: number,
  height: number
) {
  ctx.save()
  ctx.globalAlpha = 0.18
  const cx = width / 2
  const cy = height / 2 + 10
  if (watermark === 'leprechaun' && images.logo) {
    ctx.drawImage(images.logo, cx - 150, cy - 170, 300, 300)
  } else if (watermark === 'monero' && images.monero) {
    ctx.drawImage(images.monero, cx - 140, cy - 140, 280, 280)
  } else if (watermark === 'cannabis') {
    drawCannabisLeaf(ctx, cx, cy + 40, 2.4, accent)
  } else if (watermark === 'tor') {
    drawOnion(ctx, cx, cy, 2.2, accent)
  }
  ctx.restore()
}

function foilGradient(ctx: CanvasRenderingContext2D, accent: string, foil: string, width: number) {
  const gradient = ctx.createLinearGradient(0, 0, width, 0)
  gradient.addColorStop(0, accent)
  gradient.addColorStop(0.45, foil)
  gradient.addColorStop(1, accent)
  return gradient
}

export function drawBillSide(
  ctx: CanvasRenderingContext2D,
  side: BillSide,
  design: BillDesign,
  payload: BillPayload,
  images: Images = {}
) {
  const theme = THEME_PRESETS[design.theme]
  const paper = design.primary || theme.paper
  const accent = design.accent || theme.accent
  const ink = theme.ink
  const width = BILL_WIDTH
  const height = BILL_HEIGHT

  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, mix(paper, '#ffffff', design.theme === 'classic' ? 0.08 : 0.04))
  bg.addColorStop(0.5, paper)
  bg.addColorStop(1, theme.paperDeep)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  const sheen = ctx.createLinearGradient(0, 0, width, height)
  sheen.addColorStop(0, rgba(theme.foil, 0.08))
  sheen.addColorStop(0.35, 'rgba(255,255,255,0)')
  sheen.addColorStop(0.7, rgba(accent, 0.1))
  sheen.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = sheen
  ctx.fillRect(0, 0, width, height)

  drawGuilloche(ctx, design, ink, accent, width, height)
  drawWatermark(ctx, design.watermark, images, accent, width, height)
  drawBorder(ctx, accent, ink, width, height)

  const denom = design.denomination.trim() || 'XMR'
  drawMedallion(ctx, 118, 118, denom, accent, ink)
  drawMedallion(ctx, width - 118, 118, denom, accent, ink)
  drawMedallion(ctx, 118, height - 118, denom, accent, ink)
  drawMedallion(ctx, width - 118, height - 118, denom, accent, ink)

  ctx.fillStyle = foilGradient(ctx, accent, theme.foil, width)
  ctx.font = '700 28px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.fillText(design.title || 'Monero Paper Wallet', width / 2, 78)
  ctx.fillStyle = theme.muted
  ctx.font = '500 18px Georgia, serif'
  ctx.fillText(design.motto || '', width / 2, 108)

  ctx.fillStyle = ink
  ctx.font = '700 54px Georgia, serif'
  ctx.fillText(denom, width / 2, 168)

  ctx.fillStyle = theme.muted
  ctx.font = '600 16px ui-sans-serif, sans-serif'
  ctx.fillText(side === 'front' ? 'PUBLIC  ·  DEPOSIT SIDE' : 'VAULT  ·  COLD STORAGE SIDE', width / 2, 198)
  ctx.fillText(payload.serial, width / 2, height - 78)

  drawMicroprint(ctx, 'ZERO LOGS • FUNGIBLE • UNTRACEABLE • LEPRECHAUNSWAP.IO', ink, width, height - 48)

  if (side === 'front') drawFront(ctx, design, payload, images, ink, accent, theme.muted)
  else drawBack(ctx, design, payload, ink, accent, theme.muted)
}

function drawFront(
  ctx: CanvasRenderingContext2D,
  design: BillDesign,
  payload: BillPayload,
  images: Images,
  ink: string,
  accent: string,
  muted: string
) {
  if (design.theme === 'leprechaun') {
    if (images.logo) ctx.drawImage(images.logo, 930, 230, 240, 240)
    drawCannabisLeaf(ctx, 860, 430, 1.15, accent)
    drawCannabisLeaf(ctx, 1240, 430, 1.15, accent)
  } else if (design.theme === 'obsidian' && images.monero) {
    ctx.drawImage(images.monero, 940, 240, 220, 220)
  } else if (design.theme === 'tor') {
    drawOnion(ctx, 1050, 360, 1.8, accent)
  } else {
    ctx.save()
    ctx.strokeStyle = accent
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(1050, 350, 110, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = ink
    ctx.font = '700 28px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText('MONERO', 1050, 344)
    ctx.font = '600 16px Georgia, serif'
    ctx.fillText('MAINNET', 1050, 372)
    ctx.restore()
  }

  if (design.fields.address && payload.address) {
    ctx.fillStyle = muted
    ctx.font = '600 16px ui-sans-serif, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillStyle = rgba(accent, 0.12)
    roundRect(ctx, 200, 530, 1280, 250, 16)
    ctx.fill()
    ctx.fillStyle = muted
    ctx.font = '600 16px ui-sans-serif, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('PRIMARY RECEIVE ADDRESS', 224, 562)
    ctx.fillStyle = ink
    ctx.font = '600 26px ui-monospace, SFMono-Regular, Menlo, monospace'
    wrapAddress(payload.address).forEach((line, i) => ctx.fillText(line, 224, 604 + i * 36))
  }

  if (design.fields.addressQr && payload.address) {
    drawQr(ctx, payload.address, 1560, 500, 300, design.theme === 'classic' ? '#1d3b28' : '#06110d')
    ctx.fillStyle = muted
    ctx.font = '600 14px ui-sans-serif, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('SCAN TO RECEIVE', 1710, 820)
  }
}

function drawBack(
  ctx: CanvasRenderingContext2D,
  design: BillDesign,
  payload: BillPayload,
  ink: string,
  accent: string,
  muted: string
) {
  const wallet = payload.wallet
  if (design.fields.mnemonic && wallet) {
    ctx.fillStyle = muted
    ctx.font = '600 15px ui-sans-serif, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('25-WORD MONERO SEED', 220, 228)
    wallet.words.forEach((word, index) => {
      const col = index % 5
      const row = Math.floor(index / 5)
      const x = 220 + col * 330
      const y = 246 + row * 40
      ctx.fillStyle = rgba(accent, 0.2)
      roundRect(ctx, x, y, 310, 34, 6)
      ctx.fill()
      ctx.fillStyle = accent
      ctx.font = '700 13px ui-sans-serif, sans-serif'
      ctx.fillText(String(index + 1).padStart(2, '0'), x + 10, y + 22)
      ctx.fillStyle = ink
      ctx.font = '600 16px ui-sans-serif, sans-serif'
      ctx.fillText(payload.masked ? '••••••' : word, x + 42, y + 22)
    })
  }

  if (design.fields.foldMarks) {
    ctx.save()
    ctx.setLineDash([10, 10])
    ctx.strokeStyle = rgba(accent, 0.7)
    ctx.beginPath()
    ctx.moveTo(70, 468)
    ctx.lineTo(BILL_WIDTH - 70, 468)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = muted
    ctx.font = '600 13px ui-sans-serif, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('TAMPER-EVIDENT FOLD  ·  KEEP THIS SIDE HIDDEN', BILL_WIDTH / 2, 460)
    ctx.restore()
  }

  const keyY = 500
  if (wallet && design.fields.spendKey) {
    ctx.fillStyle = rgba(accent, 0.12)
    roundRect(ctx, 200, 488, 700, 250, 14)
    ctx.fill()
    ctx.fillStyle = muted
    ctx.font = '600 14px ui-sans-serif, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('PRIVATE SPEND KEY', 220, keyY + 16)
    ctx.fillStyle = ink
    ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(maskValue(wallet.privateSpendKey, payload.masked).slice(0, 32), 220, keyY + 42)
    ctx.fillText(maskValue(wallet.privateSpendKey, payload.masked).slice(32), 220, keyY + 62)
    if (design.fields.spendQr && !payload.masked) drawQr(ctx, wallet.privateSpendKey, 220, keyY + 78, 140)
  }
  if (wallet && design.fields.viewKey) {
    ctx.fillStyle = rgba(accent, 0.12)
    roundRect(ctx, 920, 488, 700, 250, 14)
    ctx.fill()
    ctx.fillStyle = muted
    ctx.font = '600 14px ui-sans-serif, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('PRIVATE VIEW KEY', 940, keyY + 16)
    ctx.fillStyle = ink
    ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(maskValue(wallet.privateViewKey, payload.masked).slice(0, 32), 940, keyY + 42)
    ctx.fillText(maskValue(wallet.privateViewKey, payload.masked).slice(32), 940, keyY + 62)
    if (design.fields.viewQr && !payload.masked) drawQr(ctx, wallet.privateViewKey, 940, keyY + 78, 140)
  }
  if (design.fields.restore) {
    ctx.fillStyle = rgba(accent, 0.12)
    roundRect(ctx, 1640, 488, 260, 250, 14)
    ctx.fill()
    ctx.fillStyle = muted
    ctx.font = '600 14px ui-sans-serif, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('RESTORE', 1660, keyY + 16)
    ctx.fillStyle = ink
    ctx.font = '600 18px ui-sans-serif, sans-serif'
    ctx.fillText(payload.restoreDate, 1660, keyY + 48)
    ctx.font = '600 14px ui-sans-serif, sans-serif'
    ctx.fillText(payload.restoreHeight || 'Height unknown', 1660, keyY + 76)
    ctx.fillText('Scan from genesis', 1660, keyY + 98)
    ctx.fillText('if the height is blank', 1660, keyY + 118)
  }
}

export function drawCombinedSheet(
  ctx: CanvasRenderingContext2D,
  design: BillDesign,
  payload: BillPayload,
  images: Images = {}
) {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, BILL_WIDTH, BILL_HEIGHT * 2 + SHEET_GAP)
  ctx.save()
  drawBillSide(ctx, 'front', design, payload, images)
  ctx.restore()
  ctx.save()
  ctx.translate(0, BILL_HEIGHT + SHEET_GAP)
  drawBillSide(ctx, 'back', design, payload, images)
  ctx.restore()

  ctx.strokeStyle = '#111111'
  ctx.setLineDash([8, 8])
  ctx.beginPath()
  ctx.moveTo(40, BILL_HEIGHT + SHEET_GAP / 2)
  ctx.lineTo(BILL_WIDTH - 40, BILL_HEIGHT + SHEET_GAP / 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#111111'
  ctx.font = '600 16px ui-sans-serif, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('CUT / FOLD', BILL_WIDTH / 2, BILL_HEIGHT + SHEET_GAP / 2 - 10)

  const marks = [
    [16, 16],
    [BILL_WIDTH - 16, 16],
    [16, BILL_HEIGHT * 2 + SHEET_GAP - 16],
    [BILL_WIDTH - 16, BILL_HEIGHT * 2 + SHEET_GAP - 16]
  ]
  for (const [x, y] of marks) {
    ctx.beginPath()
    ctx.moveTo(x - 10, y)
    ctx.lineTo(x + 10, y)
    ctx.moveTo(x, y - 10)
    ctx.lineTo(x, y + 10)
    ctx.stroke()
  }
}

export async function loadBillImages(): Promise<Images> {
  const load = (src: string) =>
    new Promise<HTMLImageElement | null>(resolve => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => resolve(null)
      image.src = src
    })
  const [logo, cannabis, monero] = await Promise.all([load('/logo.png'), load('/cannabis-leaf.png'), load('/monero-symbol.png')])
  return { logo, cannabis, monero }
}
