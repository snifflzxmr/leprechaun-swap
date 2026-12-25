// IEEE CRC-32 (ISO 3309 / ITU-T V.42), the same polynomial Monero uses for the
// 25th mnemonic checksum word.

const TABLE = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let crc = i
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  TABLE[i] = crc >>> 0
}

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function crc32Text(text: string): number {
  return crc32(new TextEncoder().encode(text))
}
