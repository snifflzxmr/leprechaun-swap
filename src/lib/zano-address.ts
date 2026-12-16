import { keccak256 } from 'ethers'
import { decodeMoneroBase58, encodeMoneroBase58 } from '@/lib/monero-address'

// Zano mainnet addresses. The framing is CryptoNote base58 (the same block
// encoding as Monero) around a varint prefix, the spend and view keys, an
// optional flags byte, an optional payment id, and a 4-byte Keccak-256 checksum.
// Lengths and prefixes are from hyle-team/zano currency_config.h and
// get_account_address_as_str / get_account_address_and_payment_id_from_str.
//
// Standard (Zx) is 64 key bytes, or 65 when a flags byte is present.
// Integrated (iZ) appends a payment id of at most 128 bytes.
// Auxiliary addresses (aZx, aiZX) are the extra receive form: same keys, a
// flags byte, and the matching prefix. Gateway addresses are not native-coin
// payouts and are rejected.

const MAX_PAYMENT_ID = 128
const KEYS = 64
const WITH_FLAGS = 65

const PREFIX_STANDARD = 0xc5
const PREFIX_INTEGRATED = 0x3678
const PREFIX_INTEGRATED_V2 = 0x36f8
const PREFIX_AUXILIARY = 0x98c8
const PREFIX_AUXILIARY_INTEGRATED = 0x8a49

export type ZanoAddressKind = 'standard' | 'integrated' | 'integratedV2' | 'auxiliary' | 'auxiliaryIntegrated'

const AUXILIARY_FLAG = 0x01

export const PRIVATE_ZANO_ADDRESS_ERROR =
  'Invalid Zano address. Use a standard address (Zx), an integrated address (iZ), or an auxiliary address (aZx or aiZ).'

function keccak4(bytes: Uint8Array): Uint8Array {
  const hex = keccak256(bytes)
  const out = new Uint8Array(4)
  for (let i = 0; i < 4; i++) out[i] = Number.parseInt(hex.slice(2 + i * 2, 4 + i * 2), 16)
  return out
}

function same4(left: Uint8Array, right: Uint8Array): boolean {
  return left[0] === right[0] && left[1] === right[1] && left[2] === right[2] && left[3] === right[3]
}

function encodeVarint(value: number): Uint8Array {
  const out: number[] = []
  let n = value
  while (n >= 0x80) {
    out.push((n & 0x7f) | 0x80)
    n = Math.floor(n / 128)
  }
  out.push(n)
  return Uint8Array.from(out)
}

function readVarint(bytes: Uint8Array): { value: number; length: number } | null {
  let value = 0
  let shift = 0
  for (let i = 0; i < bytes.length && i < 8; i++) {
    const byte = bytes[i]
    value += (byte & 0x7f) * 2 ** shift
    if ((byte & 0x80) === 0) return { value, length: i + 1 }
    shift += 7
    if (shift > 28) return null
  }
  return null
}

function kindFromPrefix(prefix: number): ZanoAddressKind | null {
  if (prefix === PREFIX_STANDARD) return 'standard'
  if (prefix === PREFIX_INTEGRATED) return 'integrated'
  if (prefix === PREFIX_INTEGRATED_V2) return 'integratedV2'
  if (prefix === PREFIX_AUXILIARY) return 'auxiliary'
  if (prefix === PREFIX_AUXILIARY_INTEGRATED) return 'auxiliaryIntegrated'
  return null
}

function payloadFits(kind: ZanoAddressKind, length: number): boolean {
  // Classic integrated: 64 key bytes plus a payment id of 0..128.
  // A flags byte is required for the v2 integrated form and both auxiliary forms.
  if (kind === 'standard') return length === KEYS || length === WITH_FLAGS
  if (kind === 'integrated') return length >= KEYS && length <= KEYS + MAX_PAYMENT_ID
  if (kind === 'auxiliary') return length === WITH_FLAGS
  return length >= WITH_FLAGS && length <= WITH_FLAGS + MAX_PAYMENT_ID
}

function encodeAddr(prefix: number, payload: Uint8Array): string {
  const tag = encodeVarint(prefix)
  const body = new Uint8Array(tag.length + payload.length)
  body.set(tag, 0)
  body.set(payload, tag.length)
  const sum = keccak4(body)
  const full = new Uint8Array(body.length + 4)
  full.set(body, 0)
  full.set(sum, body.length)
  return encodeMoneroBase58(full)
}

/** Kind of a mainnet Zano address, or null when the checksum, prefix, or length does not match. */
export function zanoAddressKind(address: string): ZanoAddressKind | null {
  const value = address.trim()
  if (!value) return null
  let decoded: Uint8Array
  try {
    decoded = decodeMoneroBase58(value)
  } catch {
    return null
  }
  if (decoded.length <= 4) return null
  const body = decoded.subarray(0, decoded.length - 4)
  const checksum = decoded.subarray(decoded.length - 4)
  if (!same4(keccak4(body), checksum)) return null
  const tag = readVarint(body)
  if (!tag) return null
  const kind = kindFromPrefix(tag.value)
  if (!kind) return null
  const payload = body.subarray(tag.length)
  if (!payloadFits(kind, payload.length)) return null
  return kind
}

export function isValidZanoAddress(address: string): boolean {
  return zanoAddressKind(address) !== null
}

export function privateZanoAddressError(address: string): string | null {
  return isValidZanoAddress(address) ? null : PRIVATE_ZANO_ADDRESS_ERROR
}

/** Build a mainnet address. Tests use this to round-trip every prefix. Keys are not checked as curve points. */
export function encodeZanoAddress(input: {
  spend: Uint8Array
  view: Uint8Array
  flags?: number
  paymentId?: Uint8Array
}): string {
  if (input.spend.length !== 32 || input.view.length !== 32) throw new Error('keys')
  const flags = input.flags ?? 0
  const paymentId = input.paymentId ?? new Uint8Array()
  if (paymentId.length > MAX_PAYMENT_ID) throw new Error('payment id')
  const auxiliary = (flags & AUXILIARY_FLAG) !== 0
  const keys = new Uint8Array(32 + 32)
  keys.set(input.spend, 0)
  keys.set(input.view, 32)

  if (paymentId.length === 0) {
    if (flags === 0) return encodeAddr(PREFIX_STANDARD, keys)
    const payload = new Uint8Array(WITH_FLAGS)
    payload.set(keys, 0)
    payload[KEYS] = flags
    return encodeAddr(auxiliary ? PREFIX_AUXILIARY : PREFIX_STANDARD, payload)
  }

  if (flags === 0) {
    const payload = new Uint8Array(KEYS + paymentId.length)
    payload.set(keys, 0)
    payload.set(paymentId, KEYS)
    return encodeAddr(PREFIX_INTEGRATED, payload)
  }

  const payload = new Uint8Array(WITH_FLAGS + paymentId.length)
  payload.set(keys, 0)
  payload[KEYS] = flags
  payload.set(paymentId, WITH_FLAGS)
  return encodeAddr(auxiliary ? PREFIX_AUXILIARY_INTEGRATED : PREFIX_INTEGRATED_V2, payload)
}
