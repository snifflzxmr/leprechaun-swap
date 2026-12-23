import { decodeMoneroBase58, moneroAddressKind } from '@/lib/monero-address'
import {
  commitmentPoint,
  derivationToScalar,
  derivePublicKey,
  deriveViewTag,
  equalBytes,
  generateKeyDerivation,
  hashToScalar,
  hexToBytes,
  keccak,
  L
} from '@/lib/pay/crypto'

export type PayTxOutput = {
  amount?: number | string
  target?: {
    key?: string
    tagged_key?: { key?: string; view_tag?: string }
  }
}

export type PayTxEcdh = {
  amount?: string
  mask?: string
}

export type PayPublicTx = {
  txid: string
  inPool: boolean
  confirmations: number
  blockHeight: number | null
  version: number
  unlockTime: number
  extra: number[]
  vout: PayTxOutput[]
  rctType: number
  ecdhInfo: PayTxEcdh[]
  outPk: string[]
}

export type CheckTxKeyResult = {
  receivedPico: bigint
  confirmations: number
  inPool: boolean
}

const TXID = /^[0-9a-f]{64}$/
const TXKEY = /^[0-9a-f]{64}(?:[0-9a-f]{64})*$/

export function isTxid(value: string): boolean {
  return TXID.test(value.trim().toLowerCase())
}

export function parseTxKeys(value: string): Uint8Array[] | null {
  const hex = value.trim().toLowerCase().replace(/\s+/g, '')
  if (!TXKEY.test(hex)) return null
  const keys: Uint8Array[] = []
  for (let i = 0; i < hex.length; i += 64) {
    const bytes = hexToBytes(hex.slice(i, i + 64))
    if (!bytes || bytes.length !== 32) return null
    const scalar = bytesToScalar(bytes)
    if (scalar === null) return null
    keys.push(bytes)
  }
  return keys.length > 0 ? keys : null
}

function bytesToScalar(bytes: Uint8Array): bigint | null {
  let value = 0n
  for (let i = bytes.length - 1; i >= 0; i--) value = (value << 8n) + BigInt(bytes[i] ?? 0)
  if (value >= L) return null
  return value
}

export function payAddressKeys(address: string): { spend: Uint8Array; view: Uint8Array } | null {
  const kind = moneroAddressKind(address)
  if (kind !== 'standard' && kind !== 'subaddress') return null
  try {
    const decoded = decodeMoneroBase58(address.trim())
    if (decoded.length !== 69) return null
    return { spend: decoded.subarray(1, 33), view: decoded.subarray(33, 65) }
  } catch {
    return null
  }
}

function outputKey(output: PayTxOutput): { key: Uint8Array; viewTag: number | null } | null {
  const tagged = output.target?.tagged_key
  const hex = tagged?.key ?? output.target?.key
  if (!hex) return null
  const key = hexToBytes(hex)
  if (!key || key.length !== 32) return null
  if (!tagged) return { key, viewTag: null }
  const tagHex = tagged.view_tag
  if (!tagHex) return { key, viewTag: null }
  const tag = hexToBytes(tagHex)
  if (!tag || tag.length < 1) return null
  return { key, viewTag: tag[0] ?? 0 }
}

function readVarint(bytes: Uint8Array, offset: number): { value: number; next: number } | null {
  let value = 0
  let shift = 0
  let i = offset
  while (i < bytes.length) {
    const byte = bytes[i] ?? 0
    value |= (byte & 0x7f) << shift
    i += 1
    if ((byte & 0x80) === 0) return { value, next: i }
    shift += 7
    if (shift > 28) return null
  }
  return null
}

export function parseTxExtra(extra: number[]): { txPub: Uint8Array; additional: Uint8Array[] } | null {
  const bytes = Uint8Array.from(extra)
  let i = 0
  let txPub: Uint8Array | null = null
  let additional: Uint8Array[] = []
  while (i < bytes.length) {
    const tag = bytes[i] ?? 0
    i += 1
    if (tag === 0x00) continue
    if (tag === 0x01) {
      if (i + 32 > bytes.length) return null
      txPub = bytes.subarray(i, i + 32)
      i += 32
      continue
    }
    if (tag === 0x02) {
      if (i >= bytes.length) return null
      const size = bytes[i] ?? 0
      i += 1 + size
      if (i > bytes.length) return null
      continue
    }
    if (tag === 0x03) {
      const len = readVarint(bytes, i)
      if (!len) return null
      i = len.next + len.value
      if (i > bytes.length) return null
      continue
    }
    if (tag === 0x04) {
      const count = readVarint(bytes, i)
      if (!count) return null
      i = count.next
      additional = []
      for (let n = 0; n < count.value; n++) {
        if (i + 32 > bytes.length) return null
        additional.push(bytes.subarray(i, i + 32))
        i += 32
      }
      continue
    }
    return null
  }
  if (!txPub) return null
  return { txPub, additional }
}

function amountFromBytes(bytes: Uint8Array): bigint | null {
  if (bytes.length < 8) return null
  for (let i = 8; i < bytes.length; i++) {
    if ((bytes[i] ?? 0) !== 0) return null
  }
  let value = 0n
  for (let i = 7; i >= 0; i--) value = (value << 8n) + BigInt(bytes[i] ?? 0)
  return value
}

function scSub(left: Uint8Array, right: Uint8Array): Uint8Array {
  let a = 0n
  let b = 0n
  for (let i = 31; i >= 0; i--) {
    a = (a << 8n) + BigInt(left[i] ?? 0)
    b = (b << 8n) + BigInt(right[i] ?? 0)
  }
  let value = (a - b) % L
  if (value < 0n) value += L
  const out = new Uint8Array(32)
  for (let i = 0; i < 32; i++) {
    out[i] = Number(value & 0xffn)
    value >>= 8n
  }
  return out
}

function decodeAmount(tx: PayPublicTx, derivation: Uint8Array, index: number): bigint | null {
  if (tx.version === 1 || tx.rctType === 0) {
    const amount = tx.vout[index]?.amount
    if (typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 0) return BigInt(amount)
    if (typeof amount === 'string' && /^\d+$/.test(amount)) return BigInt(amount)
    return null
  }
  const ecdh = tx.ecdhInfo[index]
  const outPk = hexToBytes(tx.outPk[index] ?? '')
  if (!ecdh?.amount || !outPk || outPk.length !== 32) return null
  const shared = scalarBytes(derivationToScalar(derivation, index))
  const short = tx.rctType >= 4
  let mask: Uint8Array
  let amountBytes: Uint8Array
  if (short) {
    const encoded = hexToBytes(ecdh.amount)
    if (!encoded || encoded.length !== 8) return null
    const factor = keccak(concat(new TextEncoder().encode('amount'), shared))
    amountBytes = new Uint8Array(32)
    for (let i = 0; i < 8; i++) amountBytes[i] = (encoded[i] ?? 0) ^ (factor[i] ?? 0)
    mask = scalarBytes(hashToScalar(concat(new TextEncoder().encode('commitment_mask'), shared)))
  } else {
    const maskHex = ecdh.mask
    const amountHex = ecdh.amount
    if (!maskHex || !amountHex) return null
    const maskedMask = hexToBytes(maskHex)
    const maskedAmount = hexToBytes(amountHex)
    if (!maskedMask || !maskedAmount || maskedMask.length !== 32 || maskedAmount.length !== 32) return null
    const shared1 = scalarBytes(hashToScalar(shared))
    const shared2 = scalarBytes(hashToScalar(shared1))
    mask = scSub(maskedMask, shared1)
    amountBytes = scSub(maskedAmount, shared2)
  }
  if (bytesToScalar(mask) === null) return null
  const amountScalar = short ? amountFromBytes(amountBytes) : bytesToScalar(amountBytes)
  if (amountScalar === null && !short) return null
  const amount = short ? amountFromBytes(amountBytes) : amountFromBytes(amountBytes)
  if (amount === null) return null
  const maskScalar = bytesToScalar(mask)
  if (maskScalar === null) return null
  const expected = commitmentPoint(maskScalar, amount)
  if (!expected || !equalBytes(expected, outPk)) return null
  return amount
}

function scalarBytes(value: bigint): Uint8Array {
  const out = new Uint8Array(32)
  let n = value
  for (let i = 0; i < 32; i++) {
    out[i] = Number(n & 0xffn)
    n >>= 8n
  }
  return out
}

function concat(left: Uint8Array, right: Uint8Array): Uint8Array {
  const out = new Uint8Array(left.length + right.length)
  out.set(left)
  out.set(right, left.length)
  return out
}

function outputAmount(tx: PayPublicTx, derivation: Uint8Array, additional: Uint8Array[], index: number, spend: Uint8Array): bigint {
  const output = tx.vout[index]
  if (!output) return 0n
  const parsed = outputKey(output)
  if (!parsed) return 0n

  const tryDerivation = (candidate: Uint8Array): bigint | null => {
    if (parsed.viewTag !== null && deriveViewTag(candidate, index) !== parsed.viewTag) return null
    const derived = derivePublicKey(candidate, index, spend)
    if (!derived || !equalBytes(derived, parsed.key)) return null
    return decodeAmount(tx, candidate, index)
  }

  const primary = tryDerivation(derivation)
  if (primary !== null) return primary
  if (index < additional.length) {
    const extra = tryDerivation(additional[index]!)
    if (extra !== null) return extra
  }
  return 0n
}

export function checkTxKey(input: { tx: PayPublicTx; txKey: string; address: string }): CheckTxKeyResult | { error: string } {
  const keys = parseTxKeys(input.txKey)
  if (!keys) return { error: 'bad-key' }
  const address = payAddressKeys(input.address)
  if (!address) return { error: 'bad-address' }
  if (!parseTxExtra(input.tx.extra)) return { error: 'bad-tx' }

  const primary = generateKeyDerivation(address.view, keys[0]!)
  if (!primary) return { error: 'bad-key' }
  const additional: Uint8Array[] = []
  for (let i = 1; i < keys.length; i++) {
    const derivation = generateKeyDerivation(address.view, keys[i]!)
    if (!derivation) return { error: 'bad-key' }
    additional.push(derivation)
  }

  let received = 0n
  for (let i = 0; i < input.tx.vout.length; i++) {
    received += outputAmount(input.tx, primary, additional, i, address.spend)
  }

  return {
    receivedPico: received,
    confirmations: input.tx.inPool ? 0 : input.tx.confirmations,
    inPool: input.tx.inPool
  }
}

export function picoToXmr(pico: bigint): string {
  const neg = pico < 0n
  const raw = (neg ? -pico : pico).toString().padStart(13, '0')
  const whole = raw.slice(0, -12)
  let frac = raw.slice(-12)
  while (frac.endsWith('0')) frac = frac.slice(0, -1)
  return `${neg ? '-' : ''}${whole}${frac ? `.${frac}` : ''}`
}

export function xmrToPico(amount: string): bigint | null {
  const value = amount.trim()
  if (!/^\d+(\.\d{1,12})?$/.test(value)) return null
  const [whole, frac = ''] = value.split('.')
  return BigInt(whole ?? '0') * 1_000_000_000_000n + BigInt(frac.padEnd(12, '0'))
}
