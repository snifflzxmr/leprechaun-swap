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
export const RECEIPT_DPR = 2

export function drawReceipt(ctx: CanvasRenderingContext2D, parts: ReceiptParts, mascot?: CanvasImageSource | null) {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, RECEIPT_WIDTH * RECEIPT_DPR, RECEIPT_HEIGHT * RECEIPT_DPR)
  ctx.setTransform(RECEIPT_DPR, 0, 0, RECEIPT_DPR, 0, 0)

  ctx.fillStyle = '#143028'
  ctx.fillRect(0, 0, RECEIPT_WIDTH, RECEIPT_HEIGHT)

  ctx.fillStyle = '#e2b657'
  ctx.fillRect(0, 0, RECEIPT_WIDTH, 8)

  if (mascot) ctx.drawImage(mascot, 56, 36, 96, 96)

  ctx.fillStyle = '#f4efe4'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.font = '600 28px sans-serif'
  ctx.fillText(parts.host ?? HOST, mascot ? 172 : 72, 84)

  ctx.font = '600 64px sans-serif'
  ctx.fillText(`${parts.amount} ${parts.from}`, 72, 240)
  ctx.fillStyle = '#e2b657'
  ctx.fillText('→', 72, 328)
  ctx.fillStyle = '#f4efe4'
  ctx.fillText(parts.to, 150, 328)

  ctx.fillStyle = '#d5ebe0'
  ctx.font = '500 28px sans-serif'
  const meta = [parts.minutes, parts.kyc].filter(Boolean).join('  ·  ')
  ctx.fillText(meta, 72, 430)

  ctx.strokeStyle = '#245443'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(72, 486)
  ctx.lineTo(888, 486)
  ctx.stroke()
  ctx.restore()
}
