import type { MoneroWallet } from '@/lib/paper-wallet/crypto'
import { billFont } from '@/lib/paper-wallet/bill-fonts'
import {
  ADDRESS_BLOCK,
  ADDRESS_LABEL,
  BACK_CORNERS,
  BACK_HEADER,
  BACK_HEADER_PLAQUE,
  BILL_HEIGHT,
  BILL_WIDTH,
  CANNABIS_LEFT,
  CANNABIS_RIGHT,
  DEPOSIT_QR,
  DEPOSIT_QR_QUIET,
  FONT_FAMILY,
  FRONT_CORNERS,
  FRONT_TITLE,
  FRONT_TITLE_PLAQUE,
  LOGO_FILES,
  MASCOT_BOX,
  MONERO_SEAL,
  PLATE_FILES,
  RESTORE_POS,
  SEAL_ARC_RADIUS,
  SEED_COLS,
  SEED_ROWS,
  SEED_TITLE,
  SEED_TITLE_POS,
  SECURITY_RIBBON,
  SHEET_GAP,
  SIGNATURES,
  SPEND_PANEL,
  TOR_SEAL,
  BACK_FOLD_LINE,
  BACK_FOLD_Y,
  MICROPRINT,
  TREASURY_MOTTO,
  VIEW_PANEL
} from '@/lib/paper-wallet/bill-layout'
import { drawQr } from '@/lib/paper-wallet/qr'
import { THEME_PRESETS, normalizeDenomination, type BillDesign, type BillThemeId } from '@/lib/paper-wallet/themes'

export { BILL_HEIGHT, BILL_WIDTH, SHEET_GAP }

export type BillSide = 'front' | 'back'

export type BillPayload = {
  wallet: MoneroWallet | null
  address: string
  restoreDate: string
  restoreHeight: string
  masked: boolean
}

export type BillImages = {
  plates: Partial<Record<`${BillThemeId}-${BillSide}`, CanvasImageSource | null>>
  mascot?: CanvasImageSource | null
  monero?: CanvasImageSource | null
  tor?: CanvasImageSource | null
  cannabis?: CanvasImageSource | null
}

type Corner = { cx: number; cy: number; a: number; b: number; gold: boolean }

const denomFitCache = new Map<string, number>()

function maskValue(value: string, masked: boolean): string {
  if (!masked) return value
  return '•'.repeat(Math.min(48, Math.max(12, value.length)))
}

function hexLines(value: string): string[] {
  return [value.slice(0, 16), value.slice(16, 32), value.slice(32, 48), value.slice(48, 64)]
}

function splitAddress(address: string): [string, string] {
  const mid = Math.ceil(address.length / 2)
  return [address.slice(0, mid), address.slice(mid)]
}

function setSpacing(ctx: CanvasRenderingContext2D, spacing: number) {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`
}

function inkCenterY(ctx: CanvasRenderingContext2D, text: string, cy: number): number {
  const metrics = ctx.measureText(text)
  const ascent = metrics.actualBoundingBoxAscent || 0
  const descent = metrics.actualBoundingBoxDescent || 0
  return cy + (ascent - descent) / 2
}

function fillInkCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  spacing = 0
) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  setSpacing(ctx, spacing)
  ctx.fillText(text, cx, inkCenterY(ctx, text, cy))
  setSpacing(ctx, 0)
}

function fitTextSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  weight: number,
  start: number,
  maxWidth: number,
  spacing: number
): number {
  let size = start
  while (size > 8) {
    ctx.font = billFont(family, weight, size)
    setSpacing(ctx, spacing)
    const width = ctx.measureText(text).width
    setSpacing(ctx, 0)
    if (width <= maxWidth) return size
    size -= 1
  }
  return size
}

function drawImageBox(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource | null | undefined,
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (!image) return
  const iw = 'naturalWidth' in image ? Number(image.naturalWidth) || w : 'width' in image ? Number(image.width) || w : w
  const ih = 'naturalHeight' in image ? Number(image.naturalHeight) || h : 'height' in image ? Number(image.height) || h : h
  const scale = Math.min(w / iw, h / ih)
  const dw = iw * scale
  const dh = ih * scale
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  start: number,
  end: number,
  invert: boolean
) {
  const chars = [...text]
  if (!chars.length) return
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const span = end - start
  chars.forEach((ch, i) => {
    const t = chars.length === 1 ? 0.5 : i / (chars.length - 1)
    const angle = start + span * t
    ctx.save()
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius)
    ctx.rotate(angle + (invert ? -Math.PI / 2 : Math.PI / 2))
    ctx.fillText(ch, 0, 0)
    ctx.restore()
  })
  ctx.restore()
}

function inkFitsEllipse(data: Uint8ClampedArray, width: number, height: number, a: number, b: number): boolean {
  const cx = (width - 1) / 2
  const cy = (height - 1) / 2
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! <= 40) continue
      const dx = (x - cx) / a
      const dy = (y - cy) / b
      if (dx * dx + dy * dy > 1) return false
    }
  }
  return true
}

function fitDenomSize(text: string, a: number, b: number): number {
  const key = `${text}|${a}|${b}`
  const cached = denomFitCache.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return 48
  const safeA = Math.max(8, a - 2)
  const safeB = Math.max(8, b - 2)
  for (let size = 280; size >= 8; size--) {
    const pad = Math.ceil(size * 0.6) + 8
    canvas.width = pad * 2
    canvas.height = pad * 2
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.font = billFont(FONT_FAMILY.playfair, 800, size)
    ctx.fillStyle = '#000'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, pad, pad)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    if (inkFitsEllipse(pixels.data, canvas.width, canvas.height, safeA, safeB)) {
      denomFitCache.set(key, size)
      return size
    }
  }
  denomFitCache.set(key, 8)
  return 8
}

function drawDenomination(
  ctx: CanvasRenderingContext2D,
  text: string,
  corner: Corner,
  ink: string,
  gold: string
) {
  const size = fitDenomSize(text, corner.a, corner.b)
  ctx.save()
  ctx.font = billFont(FONT_FAMILY.playfair, 800, size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  const shadow = corner.gold ? 'rgba(90, 58, 8, 0.45)' : 'rgba(0, 0, 0, 0.28)'
  ctx.fillStyle = shadow
  ctx.fillText(text, corner.cx + 1.35, corner.cy + 1.55)
  if (corner.gold) {
    const gradient = ctx.createLinearGradient(corner.cx - corner.a, corner.cy - corner.b, corner.cx + corner.a, corner.cy + corner.b)
    gradient.addColorStop(0, '#8a6410')
    gradient.addColorStop(0.22, gold)
    gradient.addColorStop(0.48, '#fff4c2')
    gradient.addColorStop(0.72, gold)
    gradient.addColorStop(1, '#7a560c')
    ctx.fillStyle = gradient
  } else {
    ctx.fillStyle = ink
  }
  ctx.fillText(text, corner.cx, corner.cy)
  ctx.strokeStyle = corner.gold ? '#6d4e0c' : ink
  ctx.lineWidth = Math.max(1.05, size / 78)
  ctx.strokeText(text, corner.cx, corner.cy)
  ctx.strokeStyle = corner.gold ? '#fff6cc' : 'rgba(255,255,255,0.55)'
  ctx.lineWidth = Math.max(0.55, size / 140)
  ctx.strokeText(text, corner.cx - 0.35, corner.cy - 0.4)
  ctx.restore()
}

function drawGuillocheRosette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  ink: string,
  alpha: number
) {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.strokeStyle = ink
  ctx.lineWidth = 0.55
  const petals = 11
  for (let i = 0; i < petals; i++) {
    ctx.beginPath()
    for (let t = 0; t <= Math.PI * 2 + 0.02; t += 0.045) {
      const r = radius * (0.42 + 0.58 * Math.sin(t * 3 + i * 0.37))
      const x = cx + Math.cos(t + i * 0.28) * r
      const y = cy + Math.sin(t * 1.04 + i * 0.19) * r * 0.78
      if (t === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  ctx.beginPath()
  for (let t = 0; t <= Math.PI * 2 + 0.02; t += 0.04) {
    const r = radius * 0.34 * (1 + 0.18 * Math.sin(t * 8))
    const x = cx + Math.cos(t) * r * 1.15
    const y = cy + Math.sin(t) * r * 0.9
    if (t === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.restore()
}

function drawMicroprintTrack(ctx: CanvasRenderingContext2D, y: number, x0: number, x1: number, ink: string) {
  ctx.save()
  ctx.fillStyle = ink
  ctx.globalAlpha = 0.84
  ctx.font = billFont(FONT_FAMILY.cinzel, 700, 7)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const unit = MICROPRINT
  let x = x0
  while (x < x1) {
    ctx.fillText(unit, x, y)
    x += ctx.measureText(unit).width
  }
  ctx.restore()
}

function drawRibbonMotifs(ctx: CanvasRenderingContext2D, denom: string, ink: string) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(SECURITY_RIBBON.x + 4, 78, SECURITY_RIBBON.w - 8, 600)
  ctx.clip()
  ctx.fillStyle = ink
  ctx.font = billFont(FONT_FAMILY.cinzel, 700, 8)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const glyphs = ['XMR', denom, 'XMR', '2026']
  for (let y = 96, i = 0; y < 670; y += 22, i++) {
    ctx.globalAlpha = 0.16 + (i % 3) * 0.05
    ctx.fillText(glyphs[i % glyphs.length]!, SECURITY_RIBBON.cx, y)
  }
  ctx.restore()
}

function drawPanelFiligree(
  ctx: CanvasRenderingContext2D,
  panel: { left: number; top: number; right: number; bottom: number },
  ink: string
) {
  ctx.save()
  ctx.strokeStyle = ink
  ctx.globalAlpha = 0.28
  ctx.lineWidth = 0.8
  const marks: [number, number, number, number][] = [
    [panel.left + 10, panel.top + 10, 16, 16],
    [panel.right - 10, panel.top + 10, -16, 16],
    [panel.left + 10, panel.bottom - 10, 16, -16],
    [panel.right - 10, panel.bottom - 10, -16, -16]
  ]
  for (const [x, y, dx, dy] of marks) {
    ctx.beginPath()
    ctx.moveTo(x, y + dy)
    ctx.lineTo(x, y)
    ctx.lineTo(x + dx, y)
    ctx.stroke()
  }
  ctx.restore()
}

function drawFrontIntaglio(ctx: CanvasRenderingContext2D, theme: (typeof THEME_PRESETS)[BillThemeId], denom: string, leprechaun: boolean) {
  const fieldAlpha = theme.dark ? 0.09 : 0.08
  drawGuillocheRosette(ctx, 292, 268, 46, theme.ink, fieldAlpha)
  drawGuillocheRosette(ctx, 1768, 268, 46, theme.ink, fieldAlpha)
  if (!leprechaun) {
    drawGuillocheRosette(ctx, 300, 530, 52, theme.ink, fieldAlpha)
    drawGuillocheRosette(ctx, 1760, 530, 52, theme.ink, fieldAlpha)
  } else {
    drawGuillocheRosette(ctx, 300, 545, 44, theme.ink, fieldAlpha)
    drawGuillocheRosette(ctx, 1760, 545, 44, theme.ink, fieldAlpha)
  }

  ctx.save()
  ctx.globalAlpha = theme.dark ? 0.1 : 0.08
  ctx.fillStyle = theme.ink
  ctx.font = billFont(FONT_FAMILY.playfair, 800, 92)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('M', 300, 530)
  ctx.restore()

  drawRibbonMotifs(ctx, denom, theme.ink)
  drawMicroprintTrack(ctx, 43, 268, 1832, theme.ink)
  drawMicroprintTrack(ctx, 851, 268, 1488, theme.ink)

  ctx.save()
  ctx.fillStyle = theme.ink
  ctx.font = billFont(FONT_FAMILY.cinzel, 700, 11)
  fillInkCentered(ctx, 'SERIES 2026', 300, 628, 1.4)
  ctx.font = billFont(FONT_FAMILY.cinzel, 700, 9)
  fillInkCentered(ctx, 'A1', 268, 652, 1)
  fillInkCentered(ctx, 'FW B26', 1768, 560, 1)
  ctx.font = billFont(FONT_FAMILY.baskerville, 700, 9)
  fillInkCentered(ctx, TREASURY_MOTTO, 889.5, 668, 0.6)
  ctx.restore()
}

function drawBackIntaglio(ctx: CanvasRenderingContext2D, theme: (typeof THEME_PRESETS)[BillThemeId]) {
  drawGuillocheRosette(ctx, 250, 384, 70, theme.ink, 0.06)
  drawGuillocheRosette(ctx, 1850, 384, 70, theme.ink, 0.06)
  drawMicroprintTrack(ctx, 43, 268, 1832, theme.ink)
  drawMicroprintTrack(ctx, 851, 268, 1832, theme.ink)
  ctx.save()
  ctx.fillStyle = theme.muted
  ctx.font = billFont(FONT_FAMILY.cinzel, 700, 11)
  fillInkCentered(ctx, BACK_FOLD_LINE, 1050, BACK_FOLD_Y, 1.2)
  ctx.restore()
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

function drawQrInBox(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  darkTheme: boolean,
  qrDark: string
) {
  const size = Math.min(w, h) - 8
  const qx = x + (w - size) / 2
  const qy = y + (h - size) / 2
  if (darkTheme) {
    ctx.fillStyle = '#f7f1de'
    roundRect(ctx, x + 4, y + 4, w - 8, h - 8, 8)
    ctx.fill()
  }
  drawQr(ctx, text, qx, qy, size, qrDark, '#ffffff')
}

function plateFor(images: BillImages, theme: BillThemeId, side: BillSide): CanvasImageSource | null {
  return images.plates[`${theme}-${side}`] ?? null
}

export function drawBillSide(
  ctx: CanvasRenderingContext2D,
  side: BillSide,
  design: BillDesign,
  payload: BillPayload,
  images: BillImages = { plates: {} }
) {
  const theme = THEME_PRESETS[design.theme]
  const plate = plateFor(images, design.theme, side)
  ctx.clearRect(0, 0, BILL_WIDTH, BILL_HEIGHT)
  if (plate) ctx.drawImage(plate, 0, 0, BILL_WIDTH, BILL_HEIGHT)
  else {
    ctx.fillStyle = theme.dark ? '#0b2418' : '#efe6c9'
    ctx.fillRect(0, 0, BILL_WIDTH, BILL_HEIGHT)
  }

  const denom = normalizeDenomination(design.denomination)
  if (side === 'front') {
    drawFrontIntaglio(ctx, theme, denom, design.theme === 'leprechaun')
    drawFront(ctx, design, payload, images, theme, denom)
  } else {
    drawBackIntaglio(ctx, theme)
    drawBack(ctx, design, payload, theme, denom)
  }
}

function drawFront(
  ctx: CanvasRenderingContext2D,
  design: BillDesign,
  payload: BillPayload,
  images: BillImages,
  theme: (typeof THEME_PRESETS)[BillThemeId],
  denom: string
) {
  const titleSize = fitTextSize(ctx, FRONT_TITLE, FONT_FAMILY.cinzel, 800, FRONT_TITLE_PLAQUE.startSize, FRONT_TITLE_PLAQUE.maxWidth, FRONT_TITLE_PLAQUE.spacing)
  ctx.fillStyle = theme.ink
  ctx.font = billFont(FONT_FAMILY.cinzel, 800, titleSize)
  fillInkCentered(ctx, FRONT_TITLE, FRONT_TITLE_PLAQUE.cx, FRONT_TITLE_PLAQUE.cy, FRONT_TITLE_PLAQUE.spacing)

  ctx.fillStyle = theme.ink
  ctx.font = billFont(FONT_FAMILY.pinyon, 400, SIGNATURES.leftName.size)
  fillInkCentered(ctx, SIGNATURES.leftName.text, SIGNATURES.leftName.x, SIGNATURES.leftName.y)
  ctx.font = billFont(FONT_FAMILY.pinyon, 400, SIGNATURES.rightName.size)
  fillInkCentered(ctx, SIGNATURES.rightName.text, SIGNATURES.rightName.x, SIGNATURES.rightName.y)
  ctx.font = billFont(FONT_FAMILY.baskerville, 700, SIGNATURES.leftRole.size)
  fillInkCentered(ctx, SIGNATURES.leftRole.text, SIGNATURES.leftRole.x, SIGNATURES.leftRole.y, 1.5)
  fillInkCentered(ctx, SIGNATURES.rightRole.text, SIGNATURES.rightRole.x, SIGNATURES.rightRole.y, 1.5)

  drawImageBox(ctx, images.mascot, MASCOT_BOX.x, MASCOT_BOX.y, MASCOT_BOX.w, MASCOT_BOX.h)
  drawImageBox(ctx, images.monero, MONERO_SEAL.x, MONERO_SEAL.y, MONERO_SEAL.w, MONERO_SEAL.h)
  drawImageBox(ctx, images.tor, TOR_SEAL.x, TOR_SEAL.y, TOR_SEAL.w, TOR_SEAL.h)

  ctx.fillStyle = theme.ink
  ctx.font = billFont(FONT_FAMILY.cinzel, 800, 13)
  drawArcText(ctx, 'MONERO RESERVE', MONERO_SEAL.cx, MONERO_SEAL.cy, SEAL_ARC_RADIUS, Math.PI * 1.15, Math.PI * 1.85, false)
  ctx.font = billFont(FONT_FAMILY.cinzel, 800, 11)
  drawArcText(ctx, 'MAINNET · XMR', MONERO_SEAL.cx, MONERO_SEAL.cy, SEAL_ARC_RADIUS, Math.PI * 0.82, Math.PI * 0.18, true)
  ctx.font = billFont(FONT_FAMILY.cinzel, 800, 12)
  drawArcText(ctx, 'TOR ONION PRIVACY MINT', TOR_SEAL.cx, TOR_SEAL.cy, SEAL_ARC_RADIUS, Math.PI * 1.18, Math.PI * 1.82, false)
  ctx.font = billFont(FONT_FAMILY.cinzel, 800, 11)
  drawArcText(ctx, 'SERIES 2026', TOR_SEAL.cx, TOR_SEAL.cy, SEAL_ARC_RADIUS, Math.PI * 0.78, Math.PI * 0.22, true)

  if (design.theme === 'leprechaun') {
    drawImageBox(ctx, images.cannabis, CANNABIS_LEFT.x, CANNABIS_LEFT.y, CANNABIS_LEFT.w, CANNABIS_LEFT.h)
    drawImageBox(ctx, images.cannabis, CANNABIS_RIGHT.x, CANNABIS_RIGHT.y, CANNABIS_RIGHT.w, CANNABIS_RIGHT.h)
  }

  for (const corner of FRONT_CORNERS) drawDenomination(ctx, denom, corner, theme.ink, theme.gold)

  if (design.fields.address && payload.address) {
    const [line1, line2] = splitAddress(payload.address)
    let size = ADDRESS_BLOCK.startSize
    ctx.font = billFont(FONT_FAMILY.courier, 700, size)
    setSpacing(ctx, ADDRESS_BLOCK.spacing)
    while (size > 12 && Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) > ADDRESS_BLOCK.maxWidth) {
      size -= 1
      ctx.font = billFont(FONT_FAMILY.courier, 700, size)
    }
    const lineHeight = size + 2
    const labelHeight = ADDRESS_BLOCK.labelSize
    const blockHeight = lineHeight + ADDRESS_BLOCK.lineGap + lineHeight + ADDRESS_BLOCK.labelGap + labelHeight
    const top = ADDRESS_BLOCK.creamTop + (ADDRESS_BLOCK.creamBottom - ADDRESS_BLOCK.creamTop - blockHeight) / 2
    ctx.fillStyle = theme.ink
    ctx.font = billFont(FONT_FAMILY.courier, 700, size)
    fillInkCentered(ctx, line1, ADDRESS_BLOCK.cx, top + lineHeight / 2, ADDRESS_BLOCK.spacing)
    fillInkCentered(ctx, line2, ADDRESS_BLOCK.cx, top + lineHeight + ADDRESS_BLOCK.lineGap + lineHeight / 2, ADDRESS_BLOCK.spacing)
    ctx.font = billFont(FONT_FAMILY.cinzel, 700, ADDRESS_BLOCK.labelSize)
    ctx.fillStyle = theme.muted
    fillInkCentered(
      ctx,
      ADDRESS_LABEL,
      ADDRESS_BLOCK.cx,
      top + lineHeight + ADDRESS_BLOCK.lineGap + lineHeight + ADDRESS_BLOCK.labelGap + labelHeight / 2,
      ADDRESS_BLOCK.labelSpacing
    )
    setSpacing(ctx, 0)
  }

  if (design.fields.addressQr && payload.address) {
    if (theme.dark) {
      ctx.fillStyle = '#f7f1de'
      roundRect(ctx, DEPOSIT_QR_QUIET.x, DEPOSIT_QR_QUIET.y, DEPOSIT_QR_QUIET.w, DEPOSIT_QR_QUIET.h, 8)
      ctx.fill()
    }
    drawQrInBox(ctx, payload.address, DEPOSIT_QR.x, DEPOSIT_QR.y, DEPOSIT_QR.w, DEPOSIT_QR.h, false, theme.qrDark)
  }
}

function drawBack(
  ctx: CanvasRenderingContext2D,
  design: BillDesign,
  payload: BillPayload,
  theme: (typeof THEME_PRESETS)[BillThemeId],
  denom: string
) {
  const headerSize = fitTextSize(
    ctx,
    BACK_HEADER,
    FONT_FAMILY.cinzel,
    800,
    BACK_HEADER_PLAQUE.startSize,
    BACK_HEADER_PLAQUE.maxWidth,
    BACK_HEADER_PLAQUE.spacing
  )
  ctx.fillStyle = theme.ink
  ctx.font = billFont(FONT_FAMILY.cinzel, 800, headerSize)
  fillInkCentered(ctx, BACK_HEADER, BACK_HEADER_PLAQUE.cx, BACK_HEADER_PLAQUE.cy, BACK_HEADER_PLAQUE.spacing)

  for (const corner of BACK_CORNERS) drawDenomination(ctx, denom, corner, theme.ink, theme.gold)

  ctx.fillStyle = theme.ink
  ctx.font = billFont(FONT_FAMILY.cinzel, 700, SEED_TITLE_POS.size)
  fillInkCentered(ctx, SEED_TITLE, SEED_TITLE_POS.x, SEED_TITLE_POS.y, SEED_TITLE_POS.spacing)

  const wallet = payload.wallet
  if (design.fields.mnemonic && wallet) {
    wallet.words.forEach((word, index) => {
      const col = index % 5
      const row = Math.floor(index / 5)
      const x = SEED_COLS[col]!
      const y = SEED_ROWS[row]!
      ctx.fillStyle = theme.muted
      ctx.font = billFont(FONT_FAMILY.baskerville, 700, 18)
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(index + 1).padStart(2, '0'), x - 118, y)
      ctx.fillStyle = theme.ink
      ctx.font = billFont(FONT_FAMILY.baskerville, 700, 30)
      ctx.textAlign = 'left'
      ctx.fillText(payload.masked ? '••••••' : word, x - 104, y)
    })
  }

  if (wallet && design.fields.spendKey) {
    drawPanelFiligree(ctx, SPEND_PANEL, theme.ink)
    drawKeyPanel(ctx, 'PRIVATE SPEND KEY', maskValue(wallet.privateSpendKey, payload.masked), SPEND_PANEL, 'right', design.fields.spendQr && !payload.masked, wallet.privateSpendKey, theme)
  }
  if (wallet && design.fields.viewKey) {
    drawPanelFiligree(ctx, VIEW_PANEL, theme.ink)
    drawKeyPanel(ctx, 'PRIVATE VIEW KEY', maskValue(wallet.privateViewKey, payload.masked), VIEW_PANEL, 'left', design.fields.viewQr && !payload.masked, wallet.privateViewKey, theme)
  }

  if (design.fields.restore) {
    ctx.fillStyle = theme.muted
    ctx.font = billFont(FONT_FAMILY.cinzel, 700, 13)
    fillInkCentered(ctx, 'RESTORE', RESTORE_POS.x, RESTORE_POS.restoreY, 2)
    fillInkCentered(ctx, 'HEIGHT', RESTORE_POS.x, RESTORE_POS.heightY, 2)
    ctx.fillStyle = theme.ink
    ctx.font = billFont(FONT_FAMILY.baskerville, 700, 22)
    fillInkCentered(ctx, payload.restoreHeight.trim() || '—', RESTORE_POS.x, RESTORE_POS.valueY)
  }
}

function drawKeyPanel(
  ctx: CanvasRenderingContext2D,
  title: string,
  value: string,
  panel: { left: number; top: number; right: number; bottom: number },
  qrSide: 'left' | 'right',
  showQr: boolean,
  qrValue: string,
  theme: (typeof THEME_PRESETS)[BillThemeId]
) {
  const innerTop = 648
  const innerBottom = 800
  const qrSize = 112
  const qrX = qrSide === 'right' ? panel.right - qrSize - 28 : panel.left + 28
  const qrY = innerTop + (innerBottom - innerTop - qrSize) / 2
  const textLeft = qrSide === 'right' ? panel.left + 36 : qrX + qrSize + 18
  const textRight = qrSide === 'right' ? qrX - 14 : panel.right - 36
  const textCx = (textLeft + textRight) / 2

  ctx.fillStyle = theme.muted
  ctx.font = billFont(FONT_FAMILY.cinzel, 700, 14)
  fillInkCentered(ctx, title, textCx, innerTop + 18, 1.5)

  ctx.fillStyle = theme.ink
  ctx.font = billFont(FONT_FAMILY.courier, 700, 16)
  hexLines(value).forEach((line, i) => {
    fillInkCentered(ctx, line, textCx, innerTop + 44 + i * 26)
  })

  if (showQr) drawQrInBox(ctx, qrValue, qrX, qrY, qrSize, qrSize, theme.dark, theme.qrDark)
}

export function drawCombinedSheet(
  ctx: CanvasRenderingContext2D,
  design: BillDesign,
  payload: BillPayload,
  images: BillImages = { plates: {} }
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
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

let imageCache: Promise<BillImages> | null = null

export function loadBillImages(): Promise<BillImages> {
  if (imageCache) return imageCache
  imageCache = (async () => {
    const plates: BillImages['plates'] = {}
    const jobs: Promise<void>[] = []
    for (const theme of Object.keys(PLATE_FILES) as BillThemeId[]) {
      for (const side of ['front', 'back'] as BillSide[]) {
        jobs.push(
          loadImage(`/paper-wallet/${PLATE_FILES[theme][side]}`).then(image => {
            plates[`${theme}-${side}`] = image
          })
        )
      }
    }
    const [mascot, monero, tor, cannabis] = await Promise.all([
      loadImage(`/paper-wallet/${LOGO_FILES.mascot}`),
      loadImage(`/paper-wallet/${LOGO_FILES.monero}`),
      loadImage(`/paper-wallet/${LOGO_FILES.tor}`),
      loadImage(`/paper-wallet/${LOGO_FILES.cannabis}`),
      ...jobs
    ])
    return { plates, mascot, monero, tor, cannabis }
  })()
  return imageCache
}

export function imageToDataUrl(image: CanvasImageSource | null | undefined): string | null {
  if (!image) return null
  const width = 'naturalWidth' in image ? Number(image.naturalWidth) : 'width' in image ? Number(image.width) : 0
  const height = 'naturalHeight' in image ? Number(image.naturalHeight) : 'height' in image ? Number(image.height) : 0
  if (!width || !height) return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(image, 0, 0)
  return canvas.toDataURL('image/png')
}
