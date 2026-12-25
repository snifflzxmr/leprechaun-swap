const WORDS = window.MONERO_ENGLISH_WORDS
const N = 1626

function hex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}
function fromHex(value) {
  const hexValue = value.trim().toLowerCase().replace(/^0x/, '')
  if (!/^[0-9a-f]+$/.test(hexValue) || hexValue.length !== 64) return null
  const out = new Uint8Array(32)
  for (let i = 0; i < 32; i++) out[i] = parseInt(hexValue.slice(i * 2, i * 2 + 2), 16)
  return out
}
function crc32Text(text) {
  const table = crc32Text.table || (crc32Text.table = (() => {
    const t = new Uint32Array(256)
    for (let i = 0; i < 256; i++) {
      let c = i
      for (let b = 0; b < 8; b++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      t[i] = c >>> 0
    }
    return t
  })())
  const bytes = new TextEncoder().encode(text)
  let crc = 0xffffffff
  for (const byte of bytes) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}
function mnemonicFromSeed(seed) {
  const words = []
  for (let offset = 0; offset < 32; offset += 4) {
    const n = seed[offset] + seed[offset + 1] * 256 + seed[offset + 2] * 65536 + seed[offset + 3] * 16777216
    const w1 = n % N
    const w2 = (Math.floor(n / N) + w1) % N
    const w3 = (Math.floor(n / N / N) + w2) % N
    words.push(WORDS[w1], WORDS[w2], WORDS[w3])
  }
  words.push(words[crc32Text(words.map(w => w.slice(0, 3)).join('')) % 24])
  return words
}
function wordIndex(word) {
  const needle = word.trim().toLowerCase()
  const prefix = needle.slice(0, 3)
  for (let i = 0; i < WORDS.length; i++) {
    if (WORDS[i] === needle || WORDS[i].slice(0, 3) === prefix) return i
  }
  return -1
}
function seedFromMnemonic(text) {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length !== 24 && words.length !== 25) throw new Error('Need a 25-word Monero seed')
  const indexes = words.slice(0, 24).map(word => {
    const index = wordIndex(word)
    if (index < 0) throw new Error('Unknown word: ' + word)
    return index
  })
  const seed = new Uint8Array(32)
  for (let i = 0; i < 8; i++) {
    const w1 = indexes[i * 3], w2 = indexes[i * 3 + 1], w3 = indexes[i * 3 + 2]
    const n = w1 + N * ((N - w1 + w2) % N) + N * N * ((N - w2 + w3) % N)
    seed[i * 4] = n & 255
    seed[i * 4 + 1] = (n >>> 8) & 255
    seed[i * 4 + 2] = (n >>> 16) & 255
    seed[i * 4 + 3] = (n >>> 24) & 255
  }
  if (words.length === 25) {
    const expected = mnemonicFromSeed(seed)[24]
    if (WORDS[wordIndex(words[24])] !== expected) throw new Error('Checksum word does not match')
  }
  return seed
}
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const ENCODED = [0, 2, 3, 5, 6, 7, 9, 10, 11]
function encodeBlock(bytes) {
  const size = ENCODED[bytes.length]
  let value = 0n
  for (const byte of bytes) value = (value << 8n) + BigInt(byte)
  let encoded = ''
  for (let i = 0; i < size; i++) {
    encoded = ALPHABET[Number(value % 58n)] + encoded
    value /= 58n
  }
  return encoded
}
function encodeBase58(bytes) {
  let out = ''
  let index = 0
  while (index + 8 <= bytes.length) {
    out += encodeBlock(bytes.subarray(index, index + 8))
    index += 8
  }
  if (index < bytes.length) out += encodeBlock(bytes.subarray(index))
  return out
}
function walletFromSeed(seed) {
  const spend = scReduce32(seed)
  const view = scReduce32(keccak256Bytes(spend))
  const publicSpend = publicKeyFromSecret(spend)
  const publicView = publicKeyFromSecret(view)
  const payload = new Uint8Array(65)
  payload[0] = 0x12
  payload.set(publicSpend, 1)
  payload.set(publicView, 33)
  const checksum = keccak256Bytes(payload).subarray(0, 4)
  const raw = new Uint8Array(69)
  raw.set(payload)
  raw.set(checksum, 65)
  const words = mnemonicFromSeed(spend)
  return {
    privateSpendKey: hex(spend),
    privateViewKey: hex(view),
    publicSpendKey: hex(publicSpend),
    publicViewKey: hex(publicView),
    address: encodeBase58(raw),
    words,
    mnemonic: words.join(' ')
  }
}
function generateWallet(extra) {
  const seed = new Uint8Array(32)
  crypto.getRandomValues(seed)
  if (extra && extra.length) {
    const mixed = new Uint8Array(seed.length + extra.length)
    mixed.set(seed)
    mixed.set(extra, seed.length)
    return walletFromSeed(keccak256Bytes(mixed))
  }
  return walletFromSeed(seed)
}

window.LeprechaunWallet = { walletFromSeed, walletFromMnemonic: text => walletFromSeed(seedFromMnemonic(text)), walletFromSpendKey: hexKey => {
  const bytes = fromHex(hexKey)
  if (!bytes) throw new Error('Spend key must be 64 hex characters')
  return walletFromSeed(bytes)
}, generateWallet, fromHex }
