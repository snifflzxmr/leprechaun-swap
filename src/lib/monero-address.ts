import { keccak256 } from 'ethers'

// Monero mainnet addresses. The checksum is the first 4 bytes of Keccak-256
// over the preceding bytes, and the body is Monero's block base58 (not Bitcoin's).
// Standard and subaddress are 95 characters; an integrated address is 106.

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const FULL_BLOCK = 8
const FULL_ENCODED = 11
// Encoded length of a block that decodes to `index` bytes.
const ENCODED_LENGTHS = [0, 2, 3, 5, 6, 7, 9, 10, 11]

const MAINNET_STANDARD = 0x12
const MAINNET_INTEGRATED = 0x13
const MAINNET_SUBADDRESS = 0x2a

export type MoneroAddressKind = 'standard' | 'subaddress' | 'integrated'

function decodeBlock(encoded: string): Uint8Array {
  const size = ENCODED_LENGTHS.indexOf(encoded.length)
  if (size <= 0) throw new Error('bad block')

  let value = 0n
  let order = 1n
  for (let i = encoded.length - 1; i >= 0; i--) {
    const digit = ALPHABET.indexOf(encoded[i])
    if (digit < 0) throw new Error('bad symbol')
    const product = order * BigInt(digit) + value
    if (product >= 1n << 64n) throw new Error('overflow')
    value = product
    order *= 58n
  }

  if (size < FULL_BLOCK && (1n << (8n * BigInt(size))) <= value) throw new Error('overflow')

  const out = new Uint8Array(size)
  for (let i = size - 1; i >= 0; i--) {
    out[i] = Number(value & 0xffn)
    value >>= 8n
  }
  return out
}

function encodeBlock(bytes: Uint8Array): string {
  const size = ENCODED_LENGTHS[bytes.length]
  if (!size && bytes.length !== 0) throw new Error('bad block')
  let value = 0n
  for (const byte of bytes) value = (value << 8n) + BigInt(byte)
  let encoded = ''
  for (let i = 0; i < size; i++) {
    encoded = ALPHABET[Number(value % 58n)] + encoded
    value /= 58n
  }
  return encoded
}

export function encodeMoneroBase58(bytes: Uint8Array): string {
  let out = ''
  let index = 0
  while (index + FULL_BLOCK <= bytes.length) {
    out += encodeBlock(bytes.subarray(index, index + FULL_BLOCK))
    index += FULL_BLOCK
  }
  if (index < bytes.length) out += encodeBlock(bytes.subarray(index))
  return out
}

export function decodeMoneroBase58(encoded: string): Uint8Array {
  if (!encoded || encoded.length % FULL_ENCODED === 1) throw new Error('bad length')
  const full = Math.floor(encoded.length / FULL_ENCODED)
  const rest = encoded.length % FULL_ENCODED
  const restSize = ENCODED_LENGTHS.indexOf(rest)
  if (restSize < 0) throw new Error('bad length')

  const out = new Uint8Array(full * FULL_BLOCK + restSize)
  let offset = 0
  for (let i = 0; i < full; i++) {
    const block = decodeBlock(encoded.slice(i * FULL_ENCODED, (i + 1) * FULL_ENCODED))
    out.set(block, offset)
    offset += FULL_BLOCK
  }
  if (restSize > 0) out.set(decodeBlock(encoded.slice(full * FULL_ENCODED)), offset)
  return out
}

function keccak4(bytes: Uint8Array): Uint8Array {
  const hex = keccak256(bytes)
  const out = new Uint8Array(4)
  for (let i = 0; i < 4; i++) out[i] = Number.parseInt(hex.slice(2 + i * 2, 4 + i * 2), 16)
  return out
}

function same4(left: Uint8Array, right: Uint8Array): boolean {
  return left[0] === right[0] && left[1] === right[1] && left[2] === right[2] && left[3] === right[3]
}

/** Kind of a mainnet Monero address, or null when the checksum, length, or network byte does not match. */
export function moneroAddressKind(address: string): MoneroAddressKind | null {
  const value = address.trim()
  let decoded: Uint8Array
  try {
    decoded = decodeMoneroBase58(value)
  } catch {
    return null
  }

  const payload = decoded.subarray(0, decoded.length - 4)
  const checksum = decoded.subarray(decoded.length - 4)
  if (payload.length < 1 || !same4(keccak4(payload), checksum)) return null

  if (decoded.length === 69 && decoded[0] === MAINNET_STANDARD) return 'standard'
  if (decoded.length === 69 && decoded[0] === MAINNET_SUBADDRESS) return 'subaddress'
  if (decoded.length === 77 && decoded[0] === MAINNET_INTEGRATED) return 'integrated'
  return null
}

export function isValidMoneroAddress(address: string): boolean {
  return moneroAddressKind(address) !== null
}

/** THORChain pays standard mainnet addresses (4…, 95 characters) and subaddresses (8…, 95 characters). */
export function isSwapMoneroAddress(address: string): boolean {
  const kind = moneroAddressKind(address)
  return kind === 'standard' || kind === 'subaddress'
}

export const INTEGRATED_MONERO_MESSAGE =
  "Integrated addresses aren't supported by THORChain. Use a standard (4…) or subaddress (8…)."

/** Why a Monero address cannot be a THORChain destination or refund, or null when it can. */
export function moneroSwapAddressError(address: string): string | null {
  const kind = moneroAddressKind(address)
  if (kind === 'standard' || kind === 'subaddress') return null
  if (kind === 'integrated') return INTEGRATED_MONERO_MESSAGE
  return 'Invalid Monero address.'
}

export const PRIVATE_MONERO_ADDRESS_ERROR =
  'Invalid Monero address. Use a standard address (4…), a subaddress (8…), or an integrated address.'

/** Private payouts accept every mainnet kind. Anything else is rejected. */
export function privateMoneroAddressError(address: string): string | null {
  return isValidMoneroAddress(address) ? null : PRIVATE_MONERO_ADDRESS_ERROR
}
