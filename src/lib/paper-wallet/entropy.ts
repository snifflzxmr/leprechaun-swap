import { concatBytes, utf8Bytes } from '@/lib/paper-wallet/bytes'
import { keccakBytes } from '@/lib/paper-wallet/crypto'

export type EntropySource = 'system' | 'pointer' | 'dice' | 'coins' | 'typed'

export type EntropyPool = {
  pointer: Uint8Array
  dice: number[]
  coins: number[]
  typed: string
}

export function emptyEntropyPool(): EntropyPool {
  return { pointer: new Uint8Array(), dice: [], coins: [], typed: '' }
}

export function pointerSample(x: number, y: number, t: number): Uint8Array {
  const buf = new Uint8Array(12)
  const view = new DataView(buf.buffer)
  view.setUint16(0, Math.max(0, Math.min(65535, Math.round(x))))
  view.setUint16(2, Math.max(0, Math.min(65535, Math.round(y))))
  view.setUint32(4, t >>> 0)
  crypto.getRandomValues(buf.subarray(8))
  return buf
}

export function appendPointer(pool: Uint8Array, sample: Uint8Array, cap = 4096): Uint8Array {
  const next = concatBytes(pool, sample)
  return next.length > cap ? next.subarray(next.length - cap) : next
}

export function diceEntropy(rolls: number[]): Uint8Array {
  return utf8Bytes(rolls.map(n => String(n)).join(''))
}

export function coinEntropy(flips: number[]): Uint8Array {
  return utf8Bytes(flips.map(n => (n ? '1' : '0')).join(''))
}

export function extraEntropyBytes(pool: EntropyPool): Uint8Array[] {
  const parts: Uint8Array[] = []
  if (pool.pointer.length) parts.push(pool.pointer)
  if (pool.dice.length) parts.push(diceEntropy(pool.dice))
  if (pool.coins.length) parts.push(coinEntropy(pool.coins))
  if (pool.typed.trim()) parts.push(utf8Bytes(pool.typed))
  return parts
}

export function entropyBits(pool: EntropyPool): number {
  const pointerBits = Math.min(256, Math.floor(pool.pointer.length / 12) * 4)
  const diceBits = Math.floor(pool.dice.length * Math.log2(6))
  const coinBits = pool.coins.length
  const typedBits = Math.min(128, pool.typed.trim().length * 4)
  return Math.min(512, 256 + pointerBits + diceBits + coinBits + typedBits)
}

export function mixIndicator(system: Uint8Array, extra: Uint8Array[]): string {
  return Array.from(keccakBytes(concatBytes(system, ...extra)).subarray(0, 8))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
}

export function todayStamp(date = new Date()): string {
  return date.toISOString().slice(0, 10)
}

export function derivedSerial(address: string, stamp: string): string {
  const digest = keccakBytes(utf8Bytes(`${address}|${stamp}|serial`))
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let body = ''
  for (let i = 0; i < 8; i++) body += alphabet[digest[i]! % alphabet.length]
  const suffix = String.fromCharCode(65 + (digest[8]! % 26))
  return `XM ${body} ${suffix}`
}
