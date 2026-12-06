import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { etc, hashes, schnorr } from '@noble/secp256k1'
import { buildChainStatus, pickDefaultPair, unusableChains } from '../src/lib/chain-status.ts'
import { compareProviders } from '../src/lib/route-compare.ts'
import { receiptCaption } from '../src/lib/receipt-card.ts'
import { alertMessage, parseAlertRequest, sealNostrDm } from '../src/lib/alert-ping.ts'

test('a halted ETH chain is not the default buy asset', () => {
  const rows = buildChainStatus({
    thorMimir: { HALTETHTRADING: 1 },
    mayaMimir: {},
    thorInbound: [
      { chain: 'BTC', halted: false },
      { chain: 'ETH', halted: true },
      { chain: 'LTC', halted: false }
    ],
    mayaInbound: [{ chain: 'ETH', halted: true }]
  })
  const unusable = unusableChains(rows)
  assert.equal(unusable.has('ETH'), true)
  assert.equal(unusable.has('BTC'), false)
  assert.equal(unusable.has('LTC'), false)
  const assets = [
    { identifier: 'BTC.BTC', chain: 'BTC' },
    { identifier: 'ETH.ETH', chain: 'ETH' },
    { identifier: 'LTC.LTC', chain: 'LTC' },
    { identifier: 'THOR.RUNE', chain: 'THOR' }
  ]
  const picked = pickDefaultPair(assets, unusable)
  assert.equal(picked.sell?.identifier, 'BTC.BTC')
  assert.equal(picked.buy?.identifier, 'LTC.LTC')
})

test('a mistyped mimir flag does not invent a chain', () => {
  const rows = buildChainStatus({
    thorMimir: { HALTTRRONTRADING: 1, HALTTRONTRADING: 1 },
    mayaMimir: {},
    thorInbound: [{ chain: 'TRON', halted: false }],
    mayaInbound: []
  })
  assert.equal(rows.some(row => row.chain === 'TRRON'), false)
  assert.equal(rows.find(row => row.chain === 'TRON')?.thor, 'paused')
})

test('a chain paused on only one of two networks stays usable', () => {
  const rows = buildChainStatus({
    thorMimir: {},
    mayaMimir: {},
    thorInbound: [{ chain: 'BTC', halted: true }],
    mayaInbound: [{ chain: 'BTC', halted: false }]
  })
  assert.equal(unusableChains(rows).has('BTC'), false)
  assert.deepEqual(
    rows.find(row => row.chain === 'BTC'),
    { chain: 'BTC', thor: 'paused', maya: 'up' }
  )
})

test('THORChain and Maya quotes name the better output and the amount saved', () => {
  const compared = compareProviders([
    { providers: ['THORCHAIN'], expectedBuyAmount: '1.0' },
    { providers: ['MAYACHAIN'], expectedBuyAmount: '1.25' },
    { providers: ['THORCHAIN_STREAMING'], expectedBuyAmount: '0.9' }
  ])
  assert.equal(compared?.better, 'maya')
  assert.equal(compared?.saveAmount, '0.25')
  assert.equal(compareProviders([{ providers: ['THORCHAIN'], expectedBuyAmount: '1' }]), null)
})

test('a receipt caption has the pair and no address or hash', () => {
  const caption = receiptCaption({ amount: '0.1', from: 'BTC', to: 'LTC', minutes: '9 min', kyc: 'no KYC' })
  assert.equal(caption, '0.1 BTC → LTC · 9 min · no KYC · leprechaunswap.io')
  assert.equal(caption.includes('bc1'), false)
  assert.equal(caption.includes('0x'), false)
})

test('an alert body is a pair, and a wallet address is rejected', () => {
  assert.equal(alertMessage('BTC', 'LTC'), 'Swap finished: BTC → LTC')
  assert.equal(parseAlertRequest({ channel: 'telegram', destination: '12345', from: 'BTC', to: 'LTC' })?.from, 'BTC')
  assert.equal(parseAlertRequest({ channel: 'telegram', destination: 'bc1qexample', from: 'BTC', to: 'LTC' }), null)
  assert.equal(parseAlertRequest({ channel: 'nostr', destination: 'zz', from: 'BTC', to: 'LTC' }), null)
})

test('a nostr ping seals to the recipient and verifies', () => {
  const sender = etc.hexToBytes('11'.repeat(32))
  const recipient = schnorr.getPublicKey(etc.hexToBytes('22'.repeat(32)))
  const event = sealNostrDm(sender, etc.bytesToHex(recipient), 'Swap finished: BTC → LTC')
  assert.equal(event.kind, 4)
  assert.equal(event.tags[0][0], 'p')
  assert.equal(event.content.includes('bc1'), false)
  const id = etc.hexToBytes(event.id)
  assert.equal(schnorr.verify(etc.hexToBytes(event.sig), id, etc.hexToBytes(event.pubkey)), true)
  assert.equal(typeof hashes.sha256, 'function')
})

test('hardware wallet packages are imported only when a connect runs', () => {
  const wallets = readFileSync(new URL('../src/lib/wallets.ts', import.meta.url), 'utf8')
  const loader = readFileSync(new URL('../src/lib/hardware-wallets.ts', import.meta.url), 'utf8')
  assert.equal(wallets.includes("from '@tcswap/wallets/ledger'"), false)
  assert.equal(wallets.includes("from '@tcswap/wallets/trezor'"), false)
  assert.equal(loader.includes("await import('@tcswap/wallets/ledger')"), true)
  assert.equal(loader.includes("await import('@tcswap/wallets/trezor')"), true)
})
