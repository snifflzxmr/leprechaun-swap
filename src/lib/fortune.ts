// Fortune cards are drawn in the browser. The input is amounts and chain names
// only — there is no field for an address or a transaction id.

export const FORTUNE_LINE_COUNT = 6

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
  theme: 'forest' | 'plasma'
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
  return lines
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

// Original drawing: hat, beard, and a clover. Not traced from the site logo.
function drawLeprechaun(ctx: CanvasRenderingContext2D, cx: number, cy: number, theme: FortuneCardInput['theme']) {
  const hat = theme === 'plasma' ? '#ff6600' : '#1f8a4c'
  const band = theme === 'plasma' ? '#ffd7a8' : '#f0c85a'
  const coat = theme === 'plasma' ? '#c2410c' : '#0e6b3c'

  ctx.save()
  ctx.translate(cx, cy)

  ctx.fillStyle = coat
  roundRect(ctx, -46, 28, 92, 70, 18)
  ctx.fill()

  ctx.fillStyle = '#f3c7a4'
  ctx.beginPath()
  ctx.arc(0, 8, 36, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = band
  ctx.beginPath()
  ctx.ellipse(0, 18, 34, 22, 0, 0, Math.PI)
  ctx.fill()

  ctx.fillStyle = hat
  ctx.beginPath()
  ctx.moveTo(-48, -8)
  ctx.lineTo(48, -8)
  ctx.lineTo(34, -22)
  ctx.lineTo(-34, -22)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(-28, -22)
  ctx.quadraticCurveTo(-6, -78, 22, -22)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = band
  roundRect(ctx, -30, -28, 60, 10, 4)
  ctx.fill()
  ctx.fillStyle = theme === 'plasma' ? '#1a0d00' : '#8a6a10'
  roundRect(ctx, -8, -30, 16, 14, 3)
  ctx.fill()

  ctx.fillStyle = '#1a120c'
  ctx.beginPath()
  ctx.arc(-12, 2, 3.2, 0, Math.PI * 2)
  ctx.arc(12, 2, 3.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#8a4b32'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(0, 10, 8, 0.2, Math.PI - 0.2)
  ctx.stroke()

  ctx.strokeStyle = theme === 'plasma' ? '#ffb067' : '#3ee6a2'
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(-78, 62, 10, 0, Math.PI * 2)
  ctx.moveTo(-68, 62)
  ctx.arc(-58, 62, 10, 0, Math.PI * 2)
  ctx.moveTo(-88, 52)
  ctx.arc(-78, 42, 10, 0, Math.PI * 2)
  ctx.moveTo(-88, 72)
  ctx.arc(-78, 82, 10, 0, Math.PI * 2)
  ctx.stroke()

  ctx.restore()
}

export function paintFortuneCard(canvas: HTMLCanvasElement, input: FortuneCardInput) {
  const width = 900
  const height = 1200
  const dpr = typeof window === 'undefined' ? 1 : Math.min(2, window.devicePixelRatio || 1)
  canvas.width = width * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const plasma = input.theme === 'plasma'
  const bg = ctx.createLinearGradient(0, 0, width, height)
  if (plasma) {
    bg.addColorStop(0, '#2a1208')
    bg.addColorStop(0.45, '#100c09')
    bg.addColorStop(1, '#3a1608')
  } else {
    bg.addColorStop(0, '#12382c')
    bg.addColorStop(0.5, '#071610')
    bg.addColorStop(1, '#1a3a18')
  }
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  const glow = ctx.createRadialGradient(160, 80, 20, 200, 120, 420)
  glow.addColorStop(0, plasma ? 'rgba(255,102,0,0.55)' : 'rgba(62,230,162,0.35)')
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  const glow2 = ctx.createRadialGradient(760, 1040, 10, 740, 1000, 380)
  glow2.addColorStop(0, plasma ? 'rgba(255,140,40,0.4)' : 'rgba(240,200,90,0.28)')
  glow2.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow2
  ctx.fillRect(0, 0, width, height)

  ctx.strokeStyle = plasma ? 'rgba(255,176,110,0.85)' : 'rgba(240,200,90,0.8)'
  ctx.lineWidth = 3
  roundRect(ctx, 36, 36, width - 72, height - 72, 36)
  ctx.stroke()

  ctx.fillStyle = plasma ? '#ffb067' : '#f0c85a'
  ctx.font = '600 28px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(input.brand.toUpperCase(), width / 2, 110)

  drawLeprechaun(ctx, width / 2 + 20, 250, input.theme)

  ctx.fillStyle = '#fff6ee'
  ctx.font = '700 54px sans-serif'
  ctx.fillText(`${input.amountFrom} ${input.tickerFrom}`, width / 2, 560)
  ctx.font = '500 28px sans-serif'
  ctx.fillStyle = plasma ? '#ffd7bf' : '#c5ddd0'
  ctx.fillText(input.chainFrom, width / 2, 608)

  ctx.fillStyle = plasma ? '#ff6600' : '#f0c85a'
  ctx.font = '700 36px sans-serif'
  ctx.fillText('↓', width / 2, 668)

  ctx.fillStyle = '#fff6ee'
  ctx.font = '700 54px sans-serif'
  ctx.fillText(`${input.amountTo} ${input.tickerTo}`, width / 2, 740)
  ctx.font = '500 28px sans-serif'
  ctx.fillStyle = plasma ? '#ffd7bf' : '#c5ddd0'
  ctx.fillText(input.chainTo, width / 2, 788)

  ctx.font = '600 32px sans-serif'
  ctx.fillStyle = '#fff6ee'
  const lines = wrap(ctx, input.line, width - 180).slice(0, 5)
  lines.forEach((line, index) => ctx.fillText(line, width / 2, 900 + index * 46))

  ctx.font = '500 22px sans-serif'
  ctx.fillStyle = plasma ? '#f0d2c0' : '#a9c8b8'
  wrap(ctx, input.caption, width - 160)
    .slice(0, 2)
    .forEach((caption, index) => ctx.fillText(caption, width / 2, 1108 + index * 30))
}
