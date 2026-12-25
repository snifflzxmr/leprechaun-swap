import { canvasToPngBlob, downloadPng } from '@/lib/fortune-export'
import { BILL_HEIGHT, BILL_WIDTH, SHEET_GAP, drawBillSide, drawCombinedSheet, type BillPayload, type BillSide } from '@/lib/paper-wallet/bill-draw'
import type { BillDesign } from '@/lib/paper-wallet/themes'

export async function renderBillPng(
  side: BillSide | 'sheet',
  design: BillDesign,
  payload: BillPayload,
  images: { logo?: CanvasImageSource | null; cannabis?: CanvasImageSource | null; monero?: CanvasImageSource | null }
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = BILL_WIDTH
  canvas.height = side === 'sheet' ? BILL_HEIGHT * 2 + SHEET_GAP : BILL_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  if (side === 'sheet') drawCombinedSheet(ctx, design, payload, images)
  else drawBillSide(ctx, side, design, payload, images)
  return canvasToPngBlob(canvas)
}

export async function downloadBillPng(
  side: BillSide | 'sheet',
  design: BillDesign,
  payload: BillPayload,
  images: { logo?: CanvasImageSource | null; cannabis?: CanvasImageSource | null; monero?: CanvasImageSource | null }
) {
  const blob = await renderBillPng(side, design, payload, images)
  downloadPng(blob, `leprechaun-monero-${side}.png`)
}

export function downloadTextFile(contents: string, filename: string, type: string) {
  const blob = new Blob([contents], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}
