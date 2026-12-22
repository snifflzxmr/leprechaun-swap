import assert from 'node:assert/strict'
import test from 'node:test'
import { PAIR_PAGES, pairBySlug, swapHref } from '../src/lib/pair-pages.ts'
import {
  assetCaption,
  classifySwap,
  explorerTxUrl,
  formatBaseAmount,
  normalizeLookupInput,
  parseAsset,
  resolveLookup,
  viewFromPublicRecord
} from '../src/lib/swap-status-model.ts'

test('hash normalization accepts a tx id, an explorer link, and an order id', () => {
  assert.deepEqual(normalizeLookupInput('abcd'), { kind: 'invalid' })
  assert.deepEqual(normalizeLookupInput('zzzz'), { kind: 'invalid' })
  assert.deepEqual(normalizeLookupInput('0x' + 'ab'.repeat(32)), { kind: 'tx', hash: 'AB'.repeat(32) })
  assert.deepEqual(normalizeLookupInput('https://mempool.space/tx/' + 'cd'.repeat(32)), { kind: 'tx', hash: 'CD'.repeat(32) })
  assert.deepEqual(normalizeLookupInput('order_12345'), { kind: 'order', id: 'order_12345' })
  assert.deepEqual(resolveLookup('not-a-hash', 'auto'), { kind: 'invalid' })
  assert.deepEqual(resolveLookup('order_12345', 'private'), { kind: 'private', id: 'order_12345' })
  assert.deepEqual(resolveLookup('ab'.repeat(32), 'maya').kind, 'tx')
})

test('public amounts are 1e8 base units', () => {
  assert.equal(formatBaseAmount('100000000'), '1')
  assert.equal(formatBaseAmount('1000000'), '0.01')
  assert.equal(formatBaseAmount('10618631000'), '106.18631')
  assert.equal(formatBaseAmount('59484506600'), '594.845066')
})

test('asset captions name the chain for tokens and stay quiet for native coins', () => {
  assert.deepEqual(parseAsset('ETH.USDC-0XA0B86991C6218B36C1D19D4A2E9EB0CE3606EB48'), { chain: 'ETH', ticker: 'USDC' })
  assert.deepEqual(parseAsset('BTC~BTC'), { chain: 'BTC', ticker: 'BTC' })
  assert.equal(assetCaption({ chain: 'ETH', ticker: 'USDC' }), 'USDC on Ethereum')
  assert.equal(assetCaption({ chain: 'BTC', ticker: 'BTC' }), 'BTC')
  assert.equal(assetCaption({ chain: 'THOR', ticker: 'RUNE' }), 'RUNE')
})

test('explorer links follow the wallet SDK path shape', () => {
  const hash = 'ab'.repeat(32)
  assert.equal(explorerTxUrl('BTC', hash), `https://blockchair.com/bitcoin/transaction/${hash}`)
  assert.equal(explorerTxUrl('ETH', hash.toUpperCase()), `https://etherscan.io/tx/0x${hash.toUpperCase()}`)
  assert.equal(explorerTxUrl('ETH', '0x' + hash), `https://etherscan.io/tx/0x${hash}`)
  assert.equal(explorerTxUrl('SOL', hash), `https://solscan.io/tx/${hash}`)
  assert.equal(explorerTxUrl('BTC', '0'.repeat(64)), undefined)
})

test('an unseen hash is not a swap, and stages map onto the public statuses', () => {
  assert.equal(
    viewFromPublicRecord(undefined, { stages: { inbound_observed: { started: false, completed: false } } }),
    null
  )

  const confirming = classifySwap({
    action: { type: 'swap', status: 'pending' },
    stages: {
      inbound_observed: { completed: true },
      inbound_confirmation_counted: { completed: false, remaining_confirmation_seconds: 90 },
      inbound_finalised: { completed: false }
    }
  })
  assert.deepEqual(confirming, { status: 'confirming', detail: 'confirming' })

  const waitingOutbound = viewFromPublicRecord(
    {
      type: 'swap',
      status: 'pending',
      in: [{ address: '0xabc', txID: 'AA'.repeat(32), coins: [{ asset: 'ETH.ETH', amount: '100000000' }] }]
    },
    {
      tx: { chain: 'ETH', from_address: '0xabc', coins: [{ asset: 'ETH.ETH', amount: '100000000' }] },
      planned_out_txs: [{ chain: 'BTC', to_address: 'bc1qexample', coin: { asset: 'BTC.BTC', amount: '2000000' }, refund: false }],
      stages: {
        inbound_observed: { completed: true },
        inbound_confirmation_counted: { completed: true, remaining_confirmation_seconds: 0 },
        inbound_finalised: { completed: true },
        swap_finalised: { completed: true },
        outbound_delay: { completed: false },
        outbound_signed: { completed: false }
      }
    }
  )
  assert.equal(waitingOutbound?.status, 'pending')
  assert.equal(waitingOutbound?.detail, 'outbound')
  assert.equal(waitingOutbound?.sent.amount, '1')
  assert.equal(waitingOutbound?.received.amount, '0.02')
  assert.equal(waitingOutbound?.received.estimated, true)
  assert.equal(waitingOutbound?.received.caption, 'BTC')

  const done = viewFromPublicRecord(
    {
      type: 'swap',
      status: 'success',
      in: [{ address: 'ltc1qexample', txID: 'BB'.repeat(32), coins: [{ asset: 'LTC.LTC', amount: '10618631000' }] }],
      out: [
        { address: 'thor1affiliate', txID: '', affiliate: true, coins: [{ asset: 'THOR.RUNE', amount: '1' }] },
        { address: 'TExample', txID: 'CC'.repeat(32), coins: [{ asset: 'TRON.USDT-TR7N', amount: '449188211900' }] }
      ]
    },
    {
      tx: { chain: 'LTC' },
      stages: { swap_finalised: { completed: true }, outbound_signed: { completed: true } }
    }
  )
  assert.equal(done?.status, 'completed')
  assert.equal(done?.sent.caption, 'LTC')
  assert.equal(done?.received.caption, 'USDT on Tron')
  assert.equal(done?.received.amount, '4491.882119')
  assert.equal(done?.outbound?.hash, 'CC'.repeat(32))
  assert.equal(done?.inbound?.url, `https://blockchair.com/litecoin/transaction/${'bb'.repeat(32)}`)

  const refunded = classifySwap({ action: { type: 'refund', status: 'success' }, refundPlanned: true })
  assert.equal(refunded?.status, 'refunded')
})

test('pair pages are unique, supported-shaped, and free of unverifiable claims', () => {
  const slugs = new Set<string>()
  const intros = new Set<string>()
  const descriptions = new Set<string>()
  for (const page of PAIR_PAGES) {
    assert.equal(slugs.has(page.slug), false, page.slug)
    slugs.add(page.slug)
    assert.notEqual(page.sell.slug, page.buy.slug)
    assert.equal(intros.has(page.intro[0]), false, page.slug)
    intros.add(page.intro[0])
    assert.equal(descriptions.has(page.description), false, page.slug)
    descriptions.add(page.description)
    assert.ok(page.faqs.length >= 3)
    assert.equal(new Set(page.faqs.map(faq => faq.question)).size, page.faqs.length)
    for (const related of page.related) {
      assert.notEqual(related, page.slug)
      assert.ok(pairBySlug(related), related)
    }
    const href = swapHref(page)
    assert.match(href, /^\/sell-.+-buy-.+(\?private=true)?$/)
    const text = `${page.title} ${page.description} ${page.intro.join(' ')} ${page.faqs.map(faq => faq.answer).join(' ')}`
    assert.equal(text.includes('THORChain'), false, page.slug)
    assert.equal(text.includes('$'), false, page.slug)
    assert.equal(/\b\d+\s*(minute|hour|second)s?\b/i.test(text), false, page.slug)
  }
  assert.ok(slugs.size >= 12)
  for (const slug of ['btc-to-xmr', 'eth-to-xmr', 'sol-to-xmr', 'ltc-to-xmr', 'usdt-to-xmr', 'usdc-to-xmr', 'xmr-to-btc', 'xmr-to-eth', 'xmr-to-sol', 'xmr-to-ltc', 'btc-to-ltc', 'ltc-to-btc', 'eth-to-btc', 'btc-to-eth']) {
    assert.ok(pairBySlug(slug), slug)
  }
  assert.equal(pairBySlug('zec-to-xmr'), undefined)
  assert.equal(pairBySlug('btc-to-zec'), undefined)
})
