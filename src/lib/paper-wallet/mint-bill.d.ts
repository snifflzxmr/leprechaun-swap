import type { MoneroWallet } from '@/lib/paper-wallet/crypto'
import type { BillDesign } from '@/lib/paper-wallet/themes'

export const BILL_WIDTH: number
export const BILL_HEIGHT: number
export const SHEET_GAP: number

export type BillSide = 'front' | 'back'

export type BillPayload = {
  wallet: MoneroWallet | null
  address: string
  restoreDate: string
  restoreHeight: string
  masked: boolean
  serial: string
}

export type BillImages = {
  logo?: CanvasImageSource | null
  logoMark?: CanvasImageSource | null
  cannabis?: CanvasImageSource | null
  monero?: CanvasImageSource | null
  tor?: CanvasImageSource | null
}

export type DrawQr = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  dark?: string,
  light?: string
) => void

export function drawBillSide(
  ctx: CanvasRenderingContext2D,
  side: BillSide,
  design: BillDesign,
  payload: BillPayload,
  images?: BillImages,
  drawQr?: DrawQr
): void

export function drawCombinedSheet(
  ctx: CanvasRenderingContext2D,
  design: BillDesign,
  payload: BillPayload,
  images?: BillImages,
  drawQr?: DrawQr
): void
