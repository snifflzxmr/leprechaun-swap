// Fortune cards are drawn in the browser. The input is amounts and chain names
// only — there is no field for an address or a transaction id.

import { drawGoldCannabisLeaf, drawGoldLeafField, drawMoneroMark, drawTorOnion } from './fortune-art.ts'

export const FORTUNE_CARD_THEMES = ['cannabis', 'tor', 'monero'] as const
export type FortuneThemeName = (typeof FORTUNE_CARD_THEMES)[number]

export const FORTUNE_LINE_KEYS = {
  cannabis: ['cannabis1', 'cannabis2', 'cannabis3', 'cannabis4'],
  tor: ['tor1', 'tor2', 'tor3', 'tor4'],
  monero: ['monero1', 'monero2', 'monero3', 'monero4']
} as const

export const FORTUNE_LINE_COUNT = 4
export const FORTUNE_WIDTH = 900
export const FORTUNE_HEIGHT = 1200
export const FORTUNE_DPR = 2
export const FORTUNE_HOST = 'leprechaunswap.io'

export type FortuneCardInput = {
  amountFrom: string
  tickerFrom: string
  chainFrom: string
  amountTo: string
  tickerTo: string
  chainTo: string
  line: string
  brand: string
  caption: string
  kicker: string
  theme: FortuneThemeName
  emblem?: CanvasImageSource | null
  logo?: CanvasImageSource | null
  font?: string
  displayFont?: string
}

type Palette = {
  top: string
  mid: string
  bottom: string
  glow: string
  glow2: string
  border: string
  brand: string
  text: string
  muted: string
  arrow: string
}

const PALETTES: Record<FortuneThemeName, Palette> = {
  cannabis: {
    top: '#12351c',
    mid: '#06140a',
    bottom: '#0d2814',
    glow: 'rgba(92, 255, 122, 0.34)',
    glow2: 'rgba(232, 196, 96, 0.22)',
    border: '#d4b45a',
    brand: '#e8c860',
    text: '#f4ffe8',
    muted: '#c5e0b8',
    arrow: '#7dff6a'
  },
  tor: {
    top: '#241430',
    mid: '#100816',
    bottom: '#1c1030',
    glow: 'rgba(168, 120, 210, 0.38)',
    glow2: 'rgba(104, 176, 68, 0.18)',
    border: '#d4c2e4',
    brand: '#e4d4f0',
    text: '#f7f2fb',
    muted: '#d4c2e4',
    arrow: '#c9a6e0'
  },
  monero: {
    top: '#2a2a2a',
    mid: '#121212',
    bottom: '#1c1c1c',
    glow: 'rgba(255, 102, 0, 0.34)',
    glow2: 'rgba(255, 102, 0, 0.16)',
    border: '#ff6600',
    brand: '#ff8533',
    text: '#f4f4f4',
    muted: '#d0d0d0',
    arrow: '#ff6600'
  }
}

export function fortuneTheme(theme: string | undefined): FortuneThemeName {
  if (theme === 'tor' || theme === 'monero' || theme === 'cannabis') return theme
  return 'cannabis'
}

export function nextFortuneTheme(theme: FortuneThemeName): FortuneThemeName {
  const index = FORTUNE_CARD_THEMES.indexOf(theme)
  return FORTUNE_CARD_THEMES[(index + 1) % FORTUNE_CARD_THEMES.length] ?? 'cannabis'
}

export function fortuneIndex(seed: string, count: number): number {
  if (count <= 1) return 0
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (Math.imul(hash, 33) + seed.charCodeAt(i)) >>> 0
  return hash % count
}

export function fortuneSeed(input: Pick<FortuneCardInput, 'amountFrom' | 'tickerFrom' | 'chainFrom' | 'amountTo' | 'tickerTo' | 'chainTo'>): string {
  return [input.amountFrom, input.tickerFrom, input.chainFrom, input.amountTo, input.tickerTo, input.chainTo].join('|')
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current)
      current = word
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines : ['']
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, weight: number, size: number, family: string) {
  let next = size
  ctx.font = `${weight} ${next}px ${family}`
  while (next > 28 && ctx.measureText(text).width > maxWidth) {
    next -= 2
    ctx.font = `${weight} ${next}px ${family}`
  }
}

function drawLogo(ctx: CanvasRenderingContext2D, logo: CanvasImageSource, cx: number, cy: number, size: number) {
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  const halo = ctx.createRadialGradient(cx, cy, size * 0.18, cx, cy, size * 0.62)
  halo.addColorStop(0, 'rgba(232, 196, 96, 0.28)')
  halo.addColorStop(1, 'rgba(232, 196, 96, 0)')
  ctx.fillStyle = halo
  ctx.beginPath()
  ctx.arc(cx, cy, size * 0.62, 0, Math.PI * 2)
  ctx.fill()
  ctx.drawImage(logo, cx - size / 2, cy - size / 2, size, size)
  ctx.restore()
}

function drawEmblem(ctx: CanvasRenderingContext2D, input: FortuneCardInput, cx: number, cy: number, size: number, compact = false) {
  if (input.theme === 'cannabis') {
    if (input.emblem) ctx.drawImage(input.emblem, cx - size / 2, cy - size / 2, size, size)
    else drawGoldCannabisLeaf(ctx, cx, cy, size * 0.78)
    return
  }
  if (input.theme === 'tor') {
    drawTorOnion(ctx, cx, cy, size * 0.86, compact)
    return
  }
  drawMoneroMark(ctx, cx, cy, size)
}

export function paintFortuneCard(canvas: HTMLCanvasElement, input: FortuneCardInput) {
  const width = FORTUNE_WIDTH
  const height = FORTUNE_HEIGHT
  canvas.width = width * FORTUNE_DPR
  canvas.height = height * FORTUNE_DPR
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(FORTUNE_DPR, 0, 0, FORTUNE_DPR, 0, 0)

  const palette = PALETTES[input.theme]
  const body = input.font || 'sans-serif'
  const display = input.displayFont || body

  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, palette.top)
  bg.addColorStop(0.5, palette.mid)
  bg.addColorStop(1, palette.bottom)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  const glow = ctx.createRadialGradient(180, 140, 20, 220, 200, 400)
  glow.addColorStop(0, palette.glow)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  const glow2 = ctx.createRadialGradient(740, 1040, 10, 720, 1020, 340)
  glow2.addColorStop(0, palette.glow2)
  glow2.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow2
  ctx.fillRect(0, 0, width, height)

  drawGoldLeafField(ctx, width, height, input.theme)

  const veilRgb = input.theme === 'tor' ? '16, 8, 22' : input.theme === 'monero' ? '18, 18, 18' : '4, 12, 8'
  const veil = ctx.createRadialGradient(width / 2, 560, 70, width / 2, 620, 430)
  veil.addColorStop(0, `rgba(${veilRgb}, 0.58)`)
  veil.addColorStop(0.55, `rgba(${veilRgb}, 0.28)`)
  veil.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = veil
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = palette.border
  ctx.lineWidth = 3
  roundRect(ctx, 32, 32, width - 64, height - 64, 32)
  ctx.stroke()
  ctx.lineWidth = 1
  ctx.globalAlpha = 0.45
  roundRect(ctx, 46, 46, width - 92, height - 92, 24)
  ctx.stroke()
  ctx.globalAlpha = 1

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = palette.brand
  ctx.font = `700 18px ${body}`
  ctx.fillText(input.kicker.toUpperCase(), width / 2, 86)

  const cannabis = input.theme === 'cannabis'
  if (input.logo) {
    if (cannabis) {
      drawLogo(ctx, input.logo, width / 2, 198, 188)
    } else {
      drawLogo(ctx, input.logo, width / 2 - 108, 214, 148)
      drawEmblem(ctx, input, width / 2 + 118, 214, 118, true)
    }
  } else if (cannabis) {
    drawEmblem(ctx, input, width / 2, 220, 200)
  } else {
    drawEmblem(ctx, input, width / 2, 230, 150)
  }

  ctx.fillStyle = palette.brand
  ctx.font = `600 30px ${display}`
  ctx.fillText(input.brand, width / 2, 368)

  ctx.fillStyle = palette.text
  const from = `${input.amountFrom} ${input.tickerFrom}`.trim()
  fitFont(ctx, from, width - 180, 700, 50, body)
  ctx.fillText(from, width / 2, 448)
  ctx.font = `500 24px ${body}`
  ctx.fillStyle = palette.muted
  ctx.fillText(input.chainFrom, width / 2, 490)

  ctx.fillStyle = palette.arrow
  ctx.font = `700 32px ${body}`
  ctx.fillText('↓', width / 2, 540)

  ctx.fillStyle = palette.text
  const to = `${input.amountTo} ${input.tickerTo}`.trim()
  fitFont(ctx, to, width - 180, 700, 50, body)
  ctx.fillText(to, width / 2, 600)
  ctx.font = `500 24px ${body}`
  ctx.fillStyle = palette.muted
  ctx.fillText(input.chainTo, width / 2, 642)

  ctx.strokeStyle = palette.border
  ctx.globalAlpha = 0.45
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(120, 688)
  ctx.lineTo(width - 120, 688)
  ctx.stroke()
  ctx.globalAlpha = 1

  ctx.font = `600 30px ${display}`
  ctx.fillStyle = palette.text
  const lines = wrap(ctx, input.line, width - 180).slice(0, 4)
  const lineHeight = 42
  const quoteTop = 748
  lines.forEach((line, index) => ctx.fillText(line, width / 2, quoteTop + index * lineHeight))

  ctx.font = `500 20px ${body}`
  ctx.fillStyle = palette.muted
  const captions = wrap(ctx, input.caption, width - 160).slice(0, 2)
  captions.forEach((caption, index) => ctx.fillText(caption, width / 2, 1048 + index * 28))

  ctx.font = `600 18px ${body}`
  ctx.fillStyle = palette.brand
  ctx.fillText(FORTUNE_HOST, width / 2, 1136)
}
