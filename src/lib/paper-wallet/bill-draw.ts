import type { MoneroWallet } from '@/lib/paper-wallet/crypto'
import { drawQr } from '@/lib/paper-wallet/qr'
import {
  BILL_HEIGHT,
  BILL_WIDTH,
  SHEET_GAP,
  drawBillSide as drawMintSide,
  drawCombinedSheet as drawMintSheet,
  type BillImages,
  type BillPayload,
  type BillSide
} from '@/lib/paper-wallet/mint-bill.js'
import type { BillDesign } from '@/lib/paper-wallet/themes'

export { BILL_HEIGHT, BILL_WIDTH, SHEET_GAP }
export type { BillImages, BillPayload, BillSide }

export function drawBillSide(
  ctx: CanvasRenderingContext2D,
  side: BillSide,
  design: BillDesign,
  payload: BillPayload,
  images: BillImages = {}
) {
  drawMintSide(ctx, side, design, payload, images, drawQr)
}

export function drawCombinedSheet(ctx: CanvasRenderingContext2D, design: BillDesign, payload: BillPayload, images: BillImages = {}) {
  drawMintSheet(ctx, design, payload, images, drawQr)
}

export async function loadBillImages(): Promise<BillImages> {
  const load = (src: string) =>
    new Promise<HTMLImageElement | null>(resolve => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => resolve(null)
      image.src = src
    })
  const [logo, logoMark, cannabis, monero, tor] = await Promise.all([
    load('/logo.png'),
    load('/logo-mark.png'),
    load('/cannabis-leaf.png'),
    load('/monero-logo.svg'),
    load('/tor-onion.svg')
  ])
  return { logo, logoMark, cannabis, monero, tor }
}

export type { MoneroWallet }
