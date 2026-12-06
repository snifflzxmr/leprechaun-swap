// A share card for a finished swap. The fields are the pair, a duration, and the site name.
// Addresses and transaction hashes are not arguments, so the card cannot print them.

export type ReceiptParts = {
  amount: string
  from: string
  to: string
  minutes?: string
  kyc: string
  host?: string
}

const HOST = 'leprechaunswap.io'

export function receiptCaption(parts: ReceiptParts): string {
  const pair = `${parts.amount} ${parts.from} → ${parts.to}`
  return [pair, parts.minutes, parts.kyc, parts.host ?? HOST].filter(Boolean).join(' · ')
}

export function receiptMinutes(estimatedSeconds?: number): number | undefined {
  if (!estimatedSeconds || !Number.isFinite(estimatedSeconds) || estimatedSeconds <= 0) return undefined
  return Math.max(1, Math.round(estimatedSeconds / 60))
}

export const RECEIPT_WIDTH = 960
export const RECEIPT_HEIGHT = 540

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.beginPath()
  ctx.arc(x, y, 16, 0, Math.PI * 2)
  ctx.fill()
}

export function drawReceipt(ctx: CanvasRenderingContext2D, parts: ReceiptParts) {
  ctx.fillStyle = '#143028'
  ctx.fillRect(0, 0, RECEIPT_WIDTH, RECEIPT_HEIGHT)

  ctx.fillStyle = '#e2b657'
  ctx.fillRect(0, 0, RECEIPT_WIDTH, 8)

  ctx.fillStyle = '#3f9a62'
  leaf(ctx, 78, 78)
  leaf(ctx, 108, 78)
  leaf(ctx, 78, 108)
  leaf(ctx, 108, 108)
  ctx.fillStyle = '#e2b657'
  ctx.fillRect(90, 70, 6, 52)

  ctx.fillStyle = '#f4efe4'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = '600 28px sans-serif'
  ctx.fillText(parts.host ?? HOST, 140, 92)

  ctx.font = '600 64px sans-serif'
  ctx.fillText(`${parts.amount} ${parts.from}`, 72, 230)
  ctx.fillStyle = '#e2b657'
  ctx.fillText('→', 72, 310)
  ctx.fillStyle = '#f4efe4'
  const arrow = 72 + 64
  ctx.fillText(parts.to, arrow, 310)

  ctx.fillStyle = '#c9ddd2'
  ctx.font = '500 28px sans-serif'
  const meta = [parts.minutes, parts.kyc].filter(Boolean).join('  ·  ')
  ctx.fillText(meta, 72, 420)

  ctx.strokeStyle = '#245443'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(72, 470)
  ctx.lineTo(888, 470)
  ctx.stroke()
}
