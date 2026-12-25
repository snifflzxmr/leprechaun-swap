import { ed25519 } from '@noble/curves/ed25519'
import { keccak256 } from 'ethers'
import { decodeMoneroBase58, encodeMoneroBase58, moneroAddressKind } from '@/lib/monero-address'
import { bigIntToBytesLE, bytesToBigIntLE, bytesToHex, concatBytes, hexToBytes } from '@/lib/paper-wallet/bytes'
import { crc32Text } from '@/lib/paper-wallet/crc32'
import { MONERO_ENGLISH_WORDS, MONERO_PREFIX_LENGTH, MONERO_WORD_COUNT } from '@/lib/paper-wallet/wordlist'

// Standard Monero mainnet wallet math. Original Keccak-256 (padding 0x01),
// sc_reduce32, Ed25519 public keys, Monero Base58, and the 25-word English seed.
// The same functions run in the browser and in Node tests. Nothing here talks
// to the network or writes to storage.

export const ED25519_L = (1n << 252n) + 27742317777372353535851937790883648493n
const MAINNET_STANDARD = 0x12

export type MoneroWallet = {
  seedHex: string
  privateSpendKey: string
  privateViewKey: string
  publicSpendKey: string
  publicViewKey: string
  address: string
  mnemonic: string
  words: string[]
}

export function keccakBytes(bytes: Uint8Array): Uint8Array {
  const hex = keccak256(bytes).slice(2)
  const out = hexToBytes(hex)
  if (!out || out.length !== 32) throw new Error('keccak')
  return out
}

export function scReduce32(bytes: Uint8Array): Uint8Array {
  if (bytes.length !== 32) throw new Error('scalar length')
  return bigIntToBytesLE(bytesToBigIntLE(bytes) % ED25519_L, 32)
}

export function scalarFromKey(bytes: Uint8Array): bigint {
  const reduced = scReduce32(bytes)
  const scalar = bytesToBigIntLE(reduced)
  if (scalar === 0n) throw new Error('zero scalar')
  return scalar
}

export function publicKeyFromSecret(secret: Uint8Array): Uint8Array {
  const point = ed25519.Point.BASE.multiply(scalarFromKey(secret))
  return point.toRawBytes()
}

export function encodeStandardAddress(publicSpend: Uint8Array, publicView: Uint8Array): string {
  if (publicSpend.length !== 32 || publicView.length !== 32) throw new Error('public key length')
  const payload = concatBytes(Uint8Array.of(MAINNET_STANDARD), publicSpend, publicView)
  const checksum = keccakBytes(payload).subarray(0, 4)
  return encodeMoneroBase58(concatBytes(payload, checksum))
}

export function decodeStandardAddress(address: string): { publicSpendKey: Uint8Array; publicViewKey: Uint8Array } | null {
  const value = address.trim()
  if (moneroAddressKind(value) !== 'standard') return null
  try {
    const decoded = decodeMoneroBase58(value)
    return { publicSpendKey: decoded.subarray(1, 33), publicViewKey: decoded.subarray(33, 65) }
  } catch {
    return null
  }
}

function wordIndex(word: string): number {
  const needle = word.trim().toLowerCase()
  if (!needle) return -1
  const prefix = needle.slice(0, MONERO_PREFIX_LENGTH)
  for (let i = 0; i < MONERO_ENGLISH_WORDS.length; i++) {
    const candidate = MONERO_ENGLISH_WORDS[i]
    if (candidate === needle || candidate.slice(0, MONERO_PREFIX_LENGTH) === prefix) return i
  }
  return -1
}

export function mnemonicFromSeed(seed: Uint8Array): string[] {
  if (seed.length !== 32) throw new Error('seed length')
  const words: string[] = []
  for (let offset = 0; offset < 32; offset += 4) {
    const n =
      (seed[offset] ?? 0) +
      (seed[offset + 1] ?? 0) * 0x100 +
      (seed[offset + 2] ?? 0) * 0x10000 +
      (seed[offset + 3] ?? 0) * 0x1000000
    const w1 = n % MONERO_WORD_COUNT
    const w2 = (Math.floor(n / MONERO_WORD_COUNT) + w1) % MONERO_WORD_COUNT
    const w3 = (Math.floor(n / MONERO_WORD_COUNT / MONERO_WORD_COUNT) + w2) % MONERO_WORD_COUNT
    words.push(MONERO_ENGLISH_WORDS[w1]!, MONERO_ENGLISH_WORDS[w2]!, MONERO_ENGLISH_WORDS[w3]!)
  }
  const checksum = crc32Text(words.map(word => word.slice(0, MONERO_PREFIX_LENGTH)).join('')) % 24
  words.push(words[checksum]!)
  return words
}

export function seedFromMnemonic(input: string | string[]): Uint8Array {
  const words = (Array.isArray(input) ? input : input.trim().toLowerCase().split(/\s+/)).filter(Boolean)
  if (words.length !== 24 && words.length !== 25) throw new Error('Monero English seeds have 25 words.')
  const data = words.slice(0, 24)
  const indexes = data.map(word => {
    const index = wordIndex(word)
    if (index < 0) throw new Error(`Unknown mnemonic word: ${word}`)
    return index
  })
  if (words.length === 25) {
    const expected = mnemonicFromSeed(seedFromIndexes(indexes))[24]
    const given = wordIndex(words[24]!)
    if (given < 0 || MONERO_ENGLISH_WORDS[given] !== expected) throw new Error('Mnemonic checksum word does not match.')
  }
  return seedFromIndexes(indexes)
}

function seedFromIndexes(indexes: number[]): Uint8Array {
  const seed = new Uint8Array(32)
  for (let i = 0; i < 8; i++) {
    const w1 = indexes[i * 3]!
    const w2 = indexes[i * 3 + 1]!
    const w3 = indexes[i * 3 + 2]!
    const n =
      w1 +
      MONERO_WORD_COUNT * ((MONERO_WORD_COUNT - w1 + w2) % MONERO_WORD_COUNT) +
      MONERO_WORD_COUNT * MONERO_WORD_COUNT * ((MONERO_WORD_COUNT - w2 + w3) % MONERO_WORD_COUNT)
    seed[i * 4] = n & 0xff
    seed[i * 4 + 1] = (n >>> 8) & 0xff
    seed[i * 4 + 2] = (n >>> 16) & 0xff
    seed[i * 4 + 3] = (n >>> 24) & 0xff
  }
  return seed
}

export function walletFromSpendKey(spendKey: Uint8Array): MoneroWallet {
  if (spendKey.length !== 32) throw new Error('spend key length')
  const privateSpend = scReduce32(spendKey)
  const privateView = scReduce32(keccakBytes(privateSpend))
  const publicSpend = publicKeyFromSecret(privateSpend)
  const publicView = publicKeyFromSecret(privateView)
  const words = mnemonicFromSeed(privateSpend)
  return {
    seedHex: bytesToHex(privateSpend),
    privateSpendKey: bytesToHex(privateSpend),
    privateViewKey: bytesToHex(privateView),
    publicSpendKey: bytesToHex(publicSpend),
    publicViewKey: bytesToHex(publicView),
    address: encodeStandardAddress(publicSpend, publicView),
    mnemonic: words.join(' '),
    words
  }
}

export function walletFromSeed(seed: Uint8Array): MoneroWallet {
  return walletFromSpendKey(seed)
}

export function walletFromMnemonic(mnemonic: string): MoneroWallet {
  return walletFromSpendKey(seedFromMnemonic(mnemonic))
}

export function walletFromHexSpendKey(hex: string): MoneroWallet {
  const bytes = hexToBytes(hex)
  if (!bytes || bytes.length !== 32) throw new Error('Private spend key must be 64 hex characters.')
  return walletFromSpendKey(bytes)
}

export function randomSeed(): Uint8Array {
  const seed = new Uint8Array(32)
  crypto.getRandomValues(seed)
  return seed
}

export function mixEntropy(parts: Uint8Array[]): Uint8Array {
  const filled = parts.filter(part => part.length > 0)
  if (filled.length === 0) return keccakBytes(randomSeed())
  return keccakBytes(concatBytes(...filled))
}

export function generateWallet(extraEntropy: Uint8Array[] = []): MoneroWallet {
  const system = randomSeed()
  const mixed = extraEntropy.length > 0 ? mixEntropy([system, ...extraEntropy]) : system
  const wallet = walletFromSeed(mixed)
  system.fill(0)
  if (mixed !== system) mixed.fill(0)
  return wallet
}

export function inspectWallet(input: { mnemonic?: string; spendKey?: string; address?: string }): {
  wallet: MoneroWallet | null
  addressOnly: string | null
  error: string | null
} {
  try {
    if (input.mnemonic?.trim()) return { wallet: walletFromMnemonic(input.mnemonic), addressOnly: null, error: null }
    if (input.spendKey?.trim()) return { wallet: walletFromHexSpendKey(input.spendKey), addressOnly: null, error: null }
    if (input.address?.trim()) {
      const decoded = decodeStandardAddress(input.address)
      if (!decoded) return { wallet: null, addressOnly: null, error: 'Enter a standard mainnet address starting with 4.' }
      return { wallet: null, addressOnly: input.address.trim(), error: null }
    }
    return { wallet: null, addressOnly: null, error: 'Paste a 25-word seed, a private spend key, or a standard address.' }
  } catch (error) {
    return { wallet: null, addressOnly: null, error: error instanceof Error ? error.message : 'Could not read that wallet.' }
  }
}

export function viewOnlyPayload(wallet: Pick<MoneroWallet, 'address' | 'privateViewKey'>, restoreDate: string): string {
  return [`Address: ${wallet.address}`, `View key: ${wallet.privateViewKey}`, `Restore date: ${restoreDate}`].join('\n')
}

export function isStandardMainnetAddress(address: string): boolean {
  return address.length === 95 && address.startsWith('4') && moneroAddressKind(address) === 'standard'
}
