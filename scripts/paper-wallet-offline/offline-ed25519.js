const P = (1n << 255n) - 19n
const L = (1n << 252n) + 27742317777372353535851937790883648493n
const D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n
const BX = 15112221349535400772501151409588531511454012693041857206046113283949847762202n
const BY = 46316835694926478169428394003475163141307993866256225615783033603165251855960n

function mod(a) {
  const r = a % P
  return r >= 0n ? r : r + P
}

function inv(a) {
  return modPow(a, P - 2n)
}

function modPow(base, exp) {
  let result = 1n
  let b = mod(base)
  let e = exp
  while (e > 0n) {
    if (e & 1n) result = mod(result * b)
    b = mod(b * b)
    e >>= 1n
  }
  return result
}

function add(p, q) {
  const [x1, y1, z1, t1] = p
  const [x2, y2, z2, t2] = q
  const a = mod((y1 - x1) * (y2 - x2))
  const b = mod((y1 + x1) * (y2 + x2))
  const c = mod(2n * t1 * t2 * D)
  const d = mod(2n * z1 * z2)
  const e = mod(b - a)
  const f = mod(d - c)
  const g = mod(d + c)
  const h = mod(b + a)
  return [mod(e * f), mod(g * h), mod(f * g), mod(e * h)]
}

function dbl(p) {
  const [x1, y1, z1] = p
  const a = mod(x1 * x1)
  const b = mod(y1 * y1)
  const c = mod(2n * z1 * z1)
  const d = mod(-a)
  const e = mod((x1 + y1) * (x1 + y1) - a - b)
  const g = mod(d + b)
  const f = mod(g - c)
  const h = mod(d - b)
  return [mod(e * f), mod(g * h), mod(f * g), mod(e * h)]
}

function mul(point, scalar) {
  let result = [0n, 1n, 1n, 0n]
  let p = point
  let k = scalar
  while (k > 0n) {
    if (k & 1n) result = add(result, p)
    p = dbl(p)
    k >>= 1n
  }
  return result
}

function encodePoint(point) {
  const [x, y, z] = point
  const zi = inv(z)
  const xa = mod(x * zi)
  const ya = mod(y * zi)
  const out = new Uint8Array(32)
  let n = ya
  for (let i = 0; i < 32; i++) {
    out[i] = Number(n & 0xffn)
    n >>= 8n
  }
  out[31] |= Number((xa & 1n) << 7n)
  return out
}

export function bytesToBigIntLE(bytes) {
  let value = 0n
  for (let i = bytes.length - 1; i >= 0; i--) value = (value << 8n) + BigInt(bytes[i])
  return value
}

export function bigIntToBytesLE(value, length) {
  const out = new Uint8Array(length)
  let rest = value
  for (let i = 0; i < length; i++) {
    out[i] = Number(rest & 0xffn)
    rest >>= 8n
  }
  return out
}

export function scReduce32(bytes) {
  return bigIntToBytesLE(bytesToBigIntLE(bytes) % L, 32)
}

export function publicKeyFromSecret(secret) {
  const scalar = bytesToBigIntLE(scReduce32(secret))
  if (scalar === 0n) throw new Error('zero scalar')
  const base = [BX, BY, 1n, mod(BX * BY)]
  return encodePoint(mul(base, scalar))
}

export { L }
