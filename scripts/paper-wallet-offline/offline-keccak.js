// Original Keccak-256 (padding 0x01). Not NIST SHA3-256.
const MASK = (1n << 64n) - 1n
const RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n, 0x000000000000808bn, 0x0000000080000001n,
  0x8000000080008081n, 0x8000000000008009n, 0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n,
  0x000000000000800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n
]
// r[x][y]
const ROT = [
  [0, 36, 3, 41, 18],
  [1, 44, 10, 45, 2],
  [62, 6, 43, 15, 61],
  [28, 55, 25, 21, 56],
  [27, 20, 39, 8, 14]
]

function rotl(value, shift) {
  if (!shift) return value
  const s = BigInt(shift)
  return ((value << s) | (value >> (64n - s))) & MASK
}

function keccakF(A) {
  for (let round = 0; round < 24; round++) {
    const C = [0n, 0n, 0n, 0n, 0n]
    for (let x = 0; x < 5; x++) C[x] = A[x][0] ^ A[x][1] ^ A[x][2] ^ A[x][3] ^ A[x][4]
    const D = [0n, 0n, 0n, 0n, 0n]
    for (let x = 0; x < 5; x++) D[x] = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1)
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) A[x][y] ^= D[x]

    const B = Array.from({ length: 5 }, () => [0n, 0n, 0n, 0n, 0n])
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        B[y][(2 * x + 3 * y) % 5] = rotl(A[x][y], ROT[x][y])
      }
    }

    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        A[x][y] = B[x][y] ^ (~B[(x + 1) % 5][y] & MASK & B[(x + 2) % 5][y])
      }
    }
    A[0][0] ^= RC[round]
  }
}

function loadLane(bytes, offset) {
  let value = 0n
  for (let i = 7; i >= 0; i--) value = (value << 8n) | BigInt(bytes[offset + i] ?? 0)
  return value
}

function emptyState() {
  return Array.from({ length: 5 }, () => [0n, 0n, 0n, 0n, 0n])
}

function xorLane(state, index, lane) {
  const x = index % 5
  const y = Math.floor(index / 5)
  state[x][y] ^= lane
}

export function keccak256Bytes(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const state = emptyState()
  const rate = 136
  let offset = 0
  while (offset + rate <= bytes.length) {
    for (let i = 0; i < rate / 8; i++) xorLane(state, i, loadLane(bytes, offset + i * 8))
    keccakF(state)
    offset += rate
  }
  const block = new Uint8Array(rate)
  block.set(bytes.subarray(offset))
  block[bytes.length - offset] ^= 0x01
  block[rate - 1] ^= 0x80
  for (let i = 0; i < rate / 8; i++) xorLane(state, i, loadLane(block, i * 8))
  keccakF(state)
  const out = new Uint8Array(32)
  for (let i = 0; i < 4; i++) {
    let lane = state[i % 5][Math.floor(i / 5)]
    for (let b = 0; b < 8; b++) {
      out[i * 8 + b] = Number(lane & 0xffn)
      lane >>= 8n
    }
  }
  return out
}
