import { createHmac, timingSafeEqual } from 'node:crypto'
import { createRequire } from 'node:module'
import { isValidMoneroAddress } from '@/lib/monero-address'
import { probeMoneroNode, verificationNodes as reachableNodes } from './node-bridge'

const require = createRequire(import.meta.url)

type Core = {
  makeAmountNonce: (baseXmr: string, opts?: { digits?: number }) => string
  makePaymentURI: (opts: { address: string; amount?: string; description?: string; networkType?: string }) => string
  qrSvg: (text: string, opts?: { moduleColor?: string; finderColor?: string; scale?: number; quietZone?: number }) => string
  xmrToPico: (amount: string) => bigint
  isValidTxid: (txid: string) => boolean
}

type VerifyResult = {
  paid: boolean
  status: string
  reason: string
  receivedXmr: number
  expectedXmr?: number
  shortfallXmr?: string
  confirmations: number
  txid: string | null
  nodesAgreed: number
  overpaid?: boolean
}

export const SANDBOX_PROOF = 'SANDBOX-PROOF'

function core(): Core {
  return require('xmr-pay/core') as Core
}

export function moneroNetwork(): 'mainnet' | 'stagenet' | 'testnet' {
  const value = (process.env.MONERO_NETWORK || 'mainnet').trim().toLowerCase()
  if (value === 'stagenet' || value === 'testnet') return value
  return 'mainnet'
}

export function moneroNodes(): string[] {
  const raw = process.env.MONERO_NODE_URL?.trim() ?? ''
  if (!raw) return ['leprechaun-node']
  return raw
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
}

export function sandboxEnabled(): boolean {
  // Demo proofs stay available outside production so the sample catalog can be checked out.
  // Production refuses SANDBOX-PROOF unless BAZAAR_SANDBOX=1 is set explicitly.
  const flag = process.env.BAZAAR_SANDBOX?.trim()
  if (flag === '1') return true
  if (flag === '0') return false
  return process.env.NODE_ENV !== 'production'
}

export async function verificationNodes(): Promise<string[]> {
  const nodes = await reachableNodes()
  if (nodes.length === 0) throw new Error('no monero rpc answered')
  return nodes
}

export { probeMoneroNode }

export function twelveDecimal(amount: string): string {
  const pico = core().xmrToPico(amount)
  const raw = pico.toString().padStart(13, '0')
  return `${raw.slice(0, -12)}.${raw.slice(-12)}`
}

export function makeOrderAmount(baseXmr: string): string {
  return twelveDecimal(core().makeAmountNonce(baseXmr))
}

export function safeQrSvg(svg: string): string {
  svg = svg.trim()
  if (!svg.startsWith('<svg ') || !svg.endsWith('</svg>') || svg.length > 200_000) throw new Error('QR unavailable')
  if (/<script|on[a-z]+\s*=|javascript:|foreignObject|<image|href\s*=|xlink:/i.test(svg)) throw new Error('QR unavailable')
  const remainder = svg.replace(/<\/?(?:svg|g|path|rect)(?:\s[^>]*)?>/g, '')
  if (remainder.trim()) throw new Error('QR unavailable')
  return svg
}

export function paymentBundle(address: string, amount: string, orderId: string) {
  if (!isValidMoneroAddress(address)) throw new Error('QR unavailable')
  if (!/^ord_[a-z0-9]+$/.test(orderId)) throw new Error('QR unavailable')
  const exact = twelveDecimal(amount)
  if (!/^\d+\.\d{12}$/.test(exact)) throw new Error('QR unavailable')
  const uri = core().makePaymentURI({
    address,
    amount: exact,
    description: orderId,
    networkType: moneroNetwork()
  })
  if (!uri.startsWith(`monero:${address}?`) || /[<>"']/.test(uri)) throw new Error('QR unavailable')
  const qr = safeQrSvg(
    core().qrSvg(uri, {
      moduleColor: '#102018',
      finderColor: '#102018',
      scale: 5,
      quietZone: 2
    })
  )
  return { amount: exact, uri, qr }
}

export function isFreshEventTs(eventTs: unknown, now = Date.now(), windowMs = 5 * 60 * 1000): boolean {
  if (typeof eventTs !== 'number' || !Number.isFinite(eventTs)) return false
  const delta = now - eventTs
  return delta <= windowMs && delta >= -60_000
}

export function signWebhook(body: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
}

export function verifyWebhook(body: string, secret: string, header: string | null | undefined): boolean {
  if (!secret || !header) return false
  const expected = Buffer.from(signWebhook(body, secret))
  const actual = Buffer.from(header)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

export function validTxid(txid: string): boolean {
  return core().isValidTxid(txid)
}

export async function addressAccepted(address: string): Promise<boolean> {
  const monero = require('monero-ts') as {
    MoneroUtils: { isValidAddress: (address: string, networkType: string) => Promise<boolean> }
  }
  return monero.MoneroUtils.isValidAddress(address, moneroNetwork())
}

export async function verifyOnChain(input: {
  txid: string
  proof: string
  address: string
  amount: string
  alreadyUsed: (txid: string) => boolean | Promise<boolean>
}): Promise<VerifyResult> {
  const nodes = await verificationNodes()
  const { verifyPayment } = require('xmr-pay') as {
    verifyPayment: (opts: Record<string, unknown>) => Promise<VerifyResult>
  }
  return verifyPayment({
    txid: input.txid,
    proof: input.proof,
    address: input.address,
    amount: input.amount,
    nodes,
    networkType: moneroNetwork(),
    minConfirmations: 1,
    quorum: 1,
    alreadyUsed: input.alreadyUsed
  })
}
