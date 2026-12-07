import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { parseAddressUri } from '../src/lib/address-uri.ts'
import { buildReceiptPdf } from '../src/lib/receipt-pdf.ts'
import { stagesFromNode } from '../src/lib/track-stages.ts'
import { buildNetworkHealth } from '../src/lib/network-health.ts'

test('wallet URIs keep the address and drop the amount', () => {
  assert.equal(parseAddressUri('bitcoin:bc1qexample?amount=0.5').address, 'bc1qexample')
  assert.equal(parseAddressUri('litecoin:ltc1qexample?amount=2').address, 'ltc1qexample')
  assert.equal(parseAddressUri('ethereum:0xabc?value=1').address, '0xabc')
  assert.equal(parseAddressUri('monero:4' + 'a'.repeat(90) + '?tx_amount=1').address.startsWith('4'), true)
  assert.equal(parseAddressUri('plain-address').address, 'plain-address')
})

test('tracker stages mark a finished outbound and a refund', () => {
  const done = stagesFromNode({
    tx: { id: 'a'.repeat(64), chain: 'THOR', coins: [{ asset: 'THOR.RUNE', amount: '400000000' }] },
    stages: {
      inbound_observed: { completed: true },
      inbound_confirmation_counted: { completed: true, remaining_confirmation_seconds: 0 },
      inbound_finalised: { completed: true },
      swap_status: { pending: false },
      swap_finalised: { completed: true },
      outbound_signed: { completed: true }
    },
    out_txs: [{ id: 'b'.repeat(64), chain: 'LTC', coins: [{ asset: 'LTC.LTC', amount: '4500000' }] }]
  })
  assert.equal(done.complete, true)
  assert.equal(done.stages.find(stage => stage.id === 'outbound_sent')?.state, 'done')
  const outbound = new URL(done.stages.find(stage => stage.id === 'outbound_sent')?.href ?? 'https://invalid.invalid/')
  assert.equal(outbound.hostname, 'blockchair.com')
  assert.equal(outbound.pathname, `/litecoin/transaction/${'b'.repeat(64)}`)

  const mid = stagesFromNode({
    tx: { id: 'c'.repeat(64), chain: 'BTC', coins: [{ asset: 'BTC.BTC', amount: '100000' }] },
    stages: {
      inbound_observed: { completed: true },
      inbound_confirmation_counted: { completed: false, remaining_confirmation_seconds: 40 }
    }
  })
  assert.equal(mid.complete, false)
  assert.equal(mid.stages.find(stage => stage.id === 'confirmations')?.state, 'active')
  assert.match(mid.stages.find(stage => stage.id === 'confirmations')?.detail || '', /40s/)

  const refund = stagesFromNode({
    tx: { id: 'd'.repeat(64), chain: 'ETH' },
    stages: { inbound_observed: { completed: true }, inbound_finalised: { completed: true }, swap_finalised: { completed: true } },
    out_txs: [{ id: 'e'.repeat(64), chain: 'ETH', memo: 'REFUND:ETH.ETH' }]
  })
  assert.equal(refund.refunded, true)
})

test('a receipt is a small PDF and health marks a halted chain', () => {
  const pdf = buildReceiptPdf({
    fromAsset: 'RUNE',
    fromAmount: '4',
    toAsset: 'LTC',
    toAmount: '0.04',
    inbound: 'ab',
    route: 'THORChain',
    when: 'local'
  })
  const text = new TextDecoder().decode(pdf)
  assert.match(text, /^%PDF-1.4/)
  assert.match(text, /Leprechaun Swap receipt/)
  assert.ok(pdf.byteLength < 5000)

  const health = buildNetworkHealth({
    inbound: [{ chain: 'ETH', halted: false, chain_trading_paused: true }, { chain: 'BTC', halted: false }],
    mimir: { HALTSIGNINGETH: 1 },
    pools: [{ asset: 'BTC.BTC', runeDepth: '100000000000', volume24h: '5000000000' }],
    runePriceUsd: 2,
    swapQueue: 3,
    outboundQueue: 1
  })
  assert.equal(health.chains.find(chain => chain.chain === 'ETH')?.trading, 'paused')
  assert.equal(health.chains.find(chain => chain.chain === 'ETH')?.signing, 'paused')
  assert.equal(health.chains.find(chain => chain.chain === 'BTC')?.trading, 'up')
  assert.equal(health.swapQueue, 3)
})

test('the camera policy is this origin only', () => {
  const headers = readFileSync(new URL('../src/lib/security-headers.ts', import.meta.url), 'utf8')
  assert.match(headers, /camera=\(self\)/)
  assert.equal(headers.includes("camera=()"), false)
})
