declare module 'cashaddrjs' {
  export function decode(address: string): { prefix: string; type: string; hash: Uint8Array }
}

declare module 'bs58' {
  const bs58: { decode(value: string): Uint8Array; encode(value: Uint8Array): string }
  export default bs58
}

declare module 'bs58check' {
  const bs58check: { decode(value: string): Uint8Array }
  export default bs58check
}
