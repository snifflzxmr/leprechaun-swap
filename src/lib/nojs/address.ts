import { fromBech32 } from '@cosmjs/encoding'
import { address as bitcoinAddress, networks, type Network } from 'bitcoinjs-lib'
import { decode as decodeCashAddr } from 'cashaddrjs'
import { isAddress } from 'ethers'
import bs58 from 'bs58'
import bs58check from 'bs58check'
import { isValidClassicAddress } from 'ripple-address-codec'
import { Chain, EVMChains } from '@tcswap/core'

// The swap form validates with getAddressValidator() from @tcswap/toolboxes.
// That barrel import pulls a directory import Node's ESM loader rejects, and
// bundling the whole toolbox into this page would drag in every chain signer.
// These checks are the same checksums that validator applies for the chains
// this page lists: EIP-55, Base58Check, CashAddr, and Bech32.

const COSMOS_HRP: Partial<Record<Chain, string>> = {
  [Chain.THORChain]: 'thor',
  [Chain.Maya]: 'maya',
  [Chain.Cosmos]: 'cosmos'
}

const UTXO_NETWORK: Partial<Record<Chain, Network>> = {
  [Chain.Bitcoin]: networks.bitcoin,
  [Chain.Litecoin]: {
    messagePrefix: '\x19Litecoin Signed Message:\n',
    bech32: 'ltc',
    bip32: { public: 0x019da462, private: 0x019d9cfe },
    pubKeyHash: 0x30,
    scriptHash: 0x32,
    wif: 0xb0
  },
  [Chain.Dogecoin]: {
    messagePrefix: '\x19Dogecoin Signed Message:\n',
    bech32: 'doge',
    bip32: { public: 0x02facafd, private: 0x02fac398 },
    pubKeyHash: 0x1e,
    scriptHash: 0x16,
    wif: 0x9e
  },
  [Chain.Dash]: {
    messagePrefix: '\x19DarkCoin Signed Message:\n',
    bech32: 'dash',
    bip32: { public: 0x02fe52cc, private: 0x02fe52f8 },
    pubKeyHash: 0x4c,
    scriptHash: 0x10,
    wif: 0xcc
  }
}

function bytes(value: Uint8Array | Buffer): Uint8Array {
  return value instanceof Uint8Array ? value : Uint8Array.from(value)
}

function base58Check(address: string): Uint8Array | null {
  try {
    return bytes(bs58check.decode(address))
  } catch {
    return null
  }
}

function utxoOk(address: string, network: Network): boolean {
  try {
    bitcoinAddress.toOutputScript(address, network)
    return true
  } catch {
    return false
  }
}

function bech32Ok(address: string, hrp: string): boolean {
  try {
    const decoded = fromBech32(address)
    return decoded.prefix === hrp && decoded.data.length >= 20
  } catch {
    return false
  }
}

function cashAddrOk(address: string): boolean {
  const candidates = address.includes(':') ? [address] : [`bitcoincash:${address}`]
  for (const candidate of candidates) {
    try {
      const decoded = decodeCashAddr(candidate)
      if (decoded.prefix === 'bitcoincash' || decoded.prefix === 'bchtest') return true
    } catch {
      // try the prefixed form next
    }
  }
  return false
}

function zcashOk(address: string): boolean {
  if (address.startsWith('tex1')) return bech32Ok(address, 'tex')
  const payload = base58Check(address)
  if (!payload || payload.length < 22) return false
  // Transparent t1 / t3: two-byte version 0x1cb8 or 0x1cbd, then a 20-byte hash.
  return payload[0] === 0x1c && (payload[1] === 0xb8 || payload[1] === 0xbd) && payload.length === 22
}

function tronOk(address: string): boolean {
  const payload = base58Check(address)
  return !!payload && payload.length === 21 && payload[0] === 0x41
}

function solanaOk(address: string): boolean {
  try {
    return bs58.decode(address).length === 32
  } catch {
    return false
  }
}

// Same check as isTaprootAddress in src/lib/swap-helpers.ts.
function isTaprootAddress(address: string): boolean {
  return address.toLowerCase().startsWith('bc1p')
}

export function canValidateChain(chain: Chain): boolean {
  if ((EVMChains as readonly string[]).includes(chain)) return true
  if (UTXO_NETWORK[chain]) return true
  if (COSMOS_HRP[chain]) return true
  return chain === Chain.BitcoinCash || chain === Chain.Zcash || chain === Chain.Tron || chain === Chain.Solana || chain === Chain.Ripple || chain === Chain.Cardano
}

function cardanoOk(address: string): boolean {
  const value = address.trim()
  if (value.length < 50 || value.length > 120 || /\s/.test(value)) return false
  if (value.startsWith('addr1') && /^[0-9a-z]+$/.test(value)) return true
  return value.startsWith('Ae2') || value.startsWith('DdzFF')
}

export function isValidChainAddress(chain: Chain, address: string): boolean {
  const value = address.trim()
  if (!value || value.length > 256 || /\s/.test(value)) return false

  if ((EVMChains as readonly string[]).includes(chain)) return isAddress(value)

  const utxo = UTXO_NETWORK[chain]
  if (utxo) return utxoOk(value, utxo)

  if (chain === Chain.BitcoinCash) return cashAddrOk(value)
  if (chain === Chain.Zcash) return zcashOk(value)
  if (chain === Chain.Tron) return tronOk(value)
  if (chain === Chain.Solana) return solanaOk(value)
  if (chain === Chain.Ripple) return isValidClassicAddress(value)
  if (chain === Chain.Cardano) return cardanoOk(value)

  const hrp = COSMOS_HRP[chain]
  if (hrp) return bech32Ok(value, hrp)

  return false
}

export function mayaRejectsTaproot(provider: string, chain: Chain, address: string): boolean {
  return provider.toUpperCase().includes('MAYA') && chain === Chain.Bitcoin && isTaprootAddress(address)
}
