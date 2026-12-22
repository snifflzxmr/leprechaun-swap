// Fortune cards are drawn in the browser. The input is amounts and chain names
// only — there is no field for an address or a transaction id.

export const FORTUNE_LINE_COUNT = 6
export const FORTUNE_WIDTH = 900
export const FORTUNE_HEIGHT = 1120
export const FORTUNE_DPR = 2

export type FortuneThemeName = 'forest' | 'plasma' | 'tor' | 'monero' | 'cannabis' | 'psilocybin'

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
  theme: FortuneThemeName
  mascot?: CanvasImageSource | null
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
  forest: {
    top: '#14382c',
    mid: '#071610',
    bottom: '#12341c',
    glow: 'rgba(62,230,162,0.28)',
    glow2: 'rgba(226,182,87,0.22)',
    border: '#e2b657',
    brand: '#e2b657',
    text: '#f4efe4',
    muted: '#d5ebe0',
    arrow: '#e2b657'
  },
  plasma: {
    top: '#2a1208',
    mid: '#100c09',
    bottom: '#3a1608',
    glow: 'rgba(255,102,0,0.4)',
    glow2: 'rgba(255,176,103,0.28)',
    border: '#ffb067',
    brand: '#ffb067',
    text: '#fff6ee',
    muted: '#f0d2c0',
    arrow: '#ff6600'
  },
  tor: {
    top: '#241430',
    mid: '#100816',
    bottom: '#1c1030',
    glow: 'rgba(168,120,210,0.35)',
    glow2: 'rgba(212,194,228,0.22)',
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
    glow: 'rgba(255,102,0,0.32)',
    glow2: 'rgba(255,102,0,0.16)',
    border: '#ff6600',
    brand: '#ff8533',
    text: '#f4f4f4',
    muted: '#d0d0d0',
    arrow: '#ff6600'
  },
  cannabis: {
    top: '#12351c',
    mid: '#06140a',
    bottom: '#0d2814',
    glow: 'rgba(92, 255, 122, 0.32)',
    glow2: 'rgba(232, 196, 96, 0.22)',
    border: '#d4b45a',
    brand: '#e8c860',
    text: '#f4ffe8',
    muted: '#c5e0b8',
    arrow: '#7dff6a'
  },
  psilocybin: {
    top: '#2a1458',
    mid: '#080414',
    bottom: '#1a0a38',
    glow: 'rgba(255, 64, 214, 0.38)',
    glow2: 'rgba(40, 240, 255, 0.26)',
    border: '#f0d078',
    brand: '#f0d078',
    text: '#f8f3ff',
    muted: '#d4c6ee',
    arrow: '#ff4fd8'
  }
}

export function fortuneTheme(theme: string | undefined): FortuneThemeName {
  if (theme === 'plasma' || theme === 'tor' || theme === 'monero' || theme === 'cannabis' || theme === 'psilocybin') return theme
  return 'forest'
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

  const glow = ctx.createRadialGradient(180, 120, 20, 220, 180, 380)
  glow.addColorStop(0, palette.glow)
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  const glow2 = ctx.createRadialGradient(740, 980, 10, 720, 960, 320)
  glow2.addColorStop(0, palette.glow2)
  glow2.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow2
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = palette.border
  ctx.lineWidth = 3
  roundRect(ctx, 32, 32, width - 64, height - 64, 32)
  ctx.stroke()

  const mascotSize = 168
  const mascotX = (width - mascotSize) / 2
  const mascotY = 64
  if (input.mascot) ctx.drawImage(input.mascot, mascotX, mascotY, mascotSize, mascotSize)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = palette.brand
  ctx.font = `600 28px ${display}`
  ctx.fillText(input.brand, width / 2, mascotY + mascotSize + 36)

  ctx.fillStyle = palette.text
  ctx.font = `700 52px ${body}`
  ctx.fillText(`${input.amountFrom} ${input.tickerFrom}`, width / 2, 430)
  ctx.font = `500 24px ${body}`
  ctx.fillStyle = palette.muted
  ctx.fillText(input.chainFrom, width / 2, 474)

  ctx.fillStyle = palette.arrow
  ctx.font = `700 32px ${body}`
  ctx.fillText('↓', width / 2, 528)

  ctx.fillStyle = palette.text
  ctx.font = `700 52px ${body}`
  ctx.fillText(`${input.amountTo} ${input.tickerTo}`, width / 2, 592)
  ctx.font = `500 24px ${body}`
  ctx.fillStyle = palette.muted
  ctx.fillText(input.chainTo, width / 2, 636)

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
  const captionTop = height - 128
  captions.forEach((caption, index) => ctx.fillText(caption, width / 2, captionTop + index * 28))
}
