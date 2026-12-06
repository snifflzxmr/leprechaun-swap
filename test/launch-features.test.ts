import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { keccak256 } from 'ethers'
import { emphasizeAddress, foreignChain } from '../src/lib/address-safety.ts'
import { encodeMoneroBase58, isValidMoneroAddress, moneroAddressKind } from '../src/lib/monero-address.ts'
import { bestExpectedOutput, streamingSavings } from '../src/lib/streaming-savings.ts'
import { isXmrAssetId, readXmrFlag, tokenIsXmr, xmrUiEnabled } from '../src/lib/xmr.ts'
import { warrantCanary } from '../src/content/warrant-canary.ts'

const STANDARD = '44AFFq5kSiGBoZ4NMDwYtN18obc8AemS33DBLWs3H7otXft3XjrpDtQGv7SqSsaBYBb98uNbr2VBBEt7f2wfn3RVGQBEP3A'
const SUBADDRESS = '888tNkZrPN6JsEgekjMnABU4TBzc2Dt29EPAvkRxbANsAnjyPbb3iQ1YBRk1UXcdRsiKc9dhwMVgN5S9cQUiyoogDavup3H'

test('monero addresses: standard, subaddress, and integrated', () => {
  assert.equal(moneroAddressKind(STANDARD), 'standard')
  assert.equal(moneroAddressKind(SUBADDRESS), 'subaddress')
  assert.equal(isValidMoneroAddress(`  ${STANDARD}  `), true)

  const body = new Uint8Array(73)
  body[0] = 0x13
  body[1] = 7
  body[33] = 9
  body[65] = 3
  const hash = keccak256(body).slice(2, 10)
  const bytes = new Uint8Array(77)
  bytes.set(body)
  for (let i = 0; i < 4; i++) bytes[73 + i] = Number.parseInt(hash.slice(i * 2, i * 2 + 2), 16)
  const integrated = encodeMoneroBase58(bytes)
  assert.equal(integrated.length, 106)
  assert.equal(moneroAddressKind(integrated), 'integrated')

  assert.equal(moneroAddressKind(STANDARD.slice(0, -1) + (STANDARD.endsWith('A') ? 'B' : 'A')), null)
  assert.equal(isValidMoneroAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'), false)
  assert.equal(isValidMoneroAddress('0x742d35Cc6634C0532925a3b844Bc454e4438f44e'), false)
})

test('address emphasis uses 6 characters on long values and 4 on shorter ones', () => {
  const long = emphasizeAddress(STANDARD)
  assert.equal(long?.head, STANDARD.slice(0, 6))
  assert.equal(long?.tail, STANDARD.slice(-6))
  assert.equal((long?.head.length ?? 0) + (long?.mid.length ?? 0) + (long?.tail.length ?? 0), STANDARD.length)

  const shorter = emphasizeAddress('bc1qxy2kgdygjrs')
  assert.equal(shorter?.head.length, 4)
  assert.equal(shorter?.tail.length, 4)
  assert.equal(emphasizeAddress('short'), null)
})

test('a different chain is named only when the expected chain does not match', () => {
  const evm = ['ETH', 'ARB', 'BASE']
  assert.equal(foreignChain(['ETH', 'ARB'], 'BTC', evm), 'EVM')
  assert.equal(foreignChain(['ETH', 'ARB'], 'ETH', evm), null)
  assert.equal(foreignChain(['BTC'], 'ETH', evm), 'BTC')
  assert.equal(foreignChain(['XMR'], 'BTC', evm), 'XMR')
  assert.equal(foreignChain([], 'BTC', evm), null)
})

test('streaming savings come from the two quote amounts', () => {
  const more = streamingSavings('1.05', '1')
  assert.equal(more?.direction, 'more')
  assert.equal(more?.percent, '5')
  assert.equal(streamingSavings('1', '1.02')?.direction, 'less')
  assert.equal(streamingSavings('1', '1')?.direction, 'same')
  assert.equal(streamingSavings('', '1'), null)
  assert.equal(streamingSavings('nope', '1'), null)
  assert.equal(bestExpectedOutput(['0.5', '1.2', '0.9']), '1.2')
})

test('xmr stays hidden unless the flag is on or the service lists it', () => {
  assert.equal(readXmrFlag({}), false)
  assert.equal(readXmrFlag({ NEXT_PUBLIC_XMR_ENABLED: 'false' }), false)
  assert.equal(readXmrFlag({ NEXT_PUBLIC_XMR_ENABLED: 'true' }), true)
  assert.equal(xmrUiEnabled(false, false), false)
  assert.equal(xmrUiEnabled(true, false), true)
  assert.equal(xmrUiEnabled(false, true), true)
  assert.equal(tokenIsXmr({ chain: 'XMR', identifier: 'XMR.XMR' }), true)
  assert.equal(tokenIsXmr({ chain: 'ETH', identifier: 'ETH.ETH' }), false)
  assert.equal(isXmrAssetId('XMR.XMR'), true)
  assert.equal(isXmrAssetId('ETH.XMR-0xabc'), false)
})

test('the warrant canary is an unsigned placeholder', () => {
  assert.equal(warrantCanary.signed, false)
  assert.match(warrantCanary.statement, /PLACEHOLDER/)
  assert.match(warrantCanary.statement, /NOT VALID/)
  assert.equal(warrantCanary.date, 'YYYY-MM-DD')
})

test('the service worker caches static files and skips api and quote responses', () => {
  const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
  assert.match(source, /path\.startsWith\('\/api\/'\)/)
  assert.match(source, /path\.includes\('\/quote'\)/)
  assert.match(source, /return false/)
  const globalSelf = globalThis as { self?: unknown }
  globalSelf.self = {
    addEventListener() {},
    skipWaiting() {},
    location: { origin: 'https://www.leprechaunswap.io' },
    clients: { claim() {} }
  }
  const cacheable = new Function(`${source}\nreturn cacheable;`)() as (url: URL) => boolean
  assert.equal(cacheable(new URL('https://www.leprechaunswap.io/api/v1/quote')), false)
  assert.equal(cacheable(new URL('https://www.leprechaunswap.io/networks/xmr.svg')), true)
  assert.equal(cacheable(new URL('https://www.leprechaunswap.io/_next/static/chunk.js')), true)
  assert.equal(cacheable(new URL('https://www.leprechaunswap.io/')), false)
  assert.equal(cacheable(new URL('https://example.com/icon.png')), false)
})
