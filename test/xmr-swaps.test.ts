import assert from 'node:assert/strict'
import test from 'node:test'
import { keccak256 } from 'ethers'
import { readFileSync } from 'node:fs'
import {
  encodeMoneroBase58,
  INTEGRATED_MONERO_MESSAGE,
  isSwapMoneroAddress,
  isValidMoneroAddress,
  moneroAddressKind,
  moneroSwapAddressError,
  privateMoneroAddressError
} from '../src/lib/monero-address.ts'
import { quoteAddressMismatch } from '../src/lib/quote-address.ts'
import { parseRescueInput } from '../src/lib/rescue/input.ts'
import { stagesFromNode } from '../src/lib/track-stages.ts'
import { xmrDeposit } from '../src/lib/xmr-deposit.ts'
import { buildXmrQuoteRequest, routeFromThorQuote } from '../src/lib/xmr-quote.ts'
import { selectQuoteChannel } from '../src/lib/quote-channel.ts'
import {
  amountToThorBase,
  readXmrFlag,
  readXmrPool,
  syntheticXmrAsset,
  withoutXmr,
  xmrLaunchBanner,
  xmrSwapsOffered
} from '../src/lib/xmr.ts'

const STANDARD = '44AFFq5kSiGBoZ4NMDwYtN18obc8AemS33DBLWs3H7otXft3XjrpDtQGv7SqSsaBYBb98uNbr2VBBEt7f2wfn3RVGQBEP3A'
const SUBADDRESS = '888tNkZrPN6JsEgekjMnABU4TBzc2Dt29EPAvkRxbANsAnjyPbb3iQ1YBRk1UXcdRsiKc9dhwMVgN5S9cQUiyoogDavup3H'
const BTC = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'

function integratedAddress(): string {
  const body = new Uint8Array(73)
  body[0] = 0x13
  body[1] = 7
  const hash = keccak256(body).slice(2, 10)
  const bytes = new Uint8Array(77)
  bytes.set(body)
  for (let i = 0; i < 4; i++) bytes[73 + i] = Number.parseInt(hash.slice(i * 2, i * 2 + 2), 16)
  return encodeMoneroBase58(bytes)
}

const OPEN_POOLS = [{ asset: 'XMR.XMR', status: 'Available' }]
const OPEN_INBOUND = [{ chain: 'XMR', halted: false }]

test('monero address kinds: standard, subaddress, and integrated', () => {
  assert.equal(moneroAddressKind(STANDARD), 'standard')
  assert.equal(moneroAddressKind(SUBADDRESS), 'subaddress')
  const integrated = integratedAddress()
  assert.equal(integrated.length, 106)
  assert.equal(moneroAddressKind(integrated), 'integrated')
  assert.equal(integrated.startsWith('4'), true)
  assert.equal(isValidMoneroAddress(integrated), true)
  assert.equal(isSwapMoneroAddress(STANDARD), true)
  assert.equal(isSwapMoneroAddress(`  ${SUBADDRESS}  `), true)
  assert.equal(isSwapMoneroAddress(integrated), false)
  assert.equal(moneroSwapAddressError(integrated), INTEGRATED_MONERO_MESSAGE)
  assert.equal(moneroSwapAddressError(STANDARD), null)
  assert.equal(moneroSwapAddressError(SUBADDRESS), null)
  assert.equal(isValidMoneroAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'), false)
  assert.equal(privateMoneroAddressError(STANDARD), null)
  assert.equal(privateMoneroAddressError(SUBADDRESS), null)
  assert.equal(privateMoneroAddressError(integrated), null)
  assert.ok(privateMoneroAddressError('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'))
  assert.ok(privateMoneroAddressError('4not-an-address'))
})

test('flag off renders no XMR asset, banner, or chain row', () => {
  assert.equal(readXmrFlag({ NEXT_PUBLIC_XMR_ENABLED: 'true' }), false)
  assert.equal(readXmrFlag({ NEXT_PUBLIC_XMR_ENABLED: 'true', XMR_SWAPS_ENABLED: 'false' }), false)
  assert.equal(xmrLaunchBanner(false), null)
  const assets = [
    { identifier: 'BTC.BTC', ticker: 'BTC', chain: 'BTC' },
    { identifier: 'XMR.XMR', ticker: 'XMR', chain: 'XMR' }
  ]
  const shown = withoutXmr(assets, false)
  assert.deepEqual(shown.map(asset => asset.ticker), ['BTC'])
  assert.equal(shown.some(asset => /xmr/i.test(`${asset.identifier} ${asset.ticker} ${asset.chain}`)), false)
  const chains = withoutXmr(
    [
      { chain: 'BTC' },
      { chain: 'XMR' }
    ],
    false
  )
  assert.deepEqual(chains.map(row => row.chain), ['BTC'])
  assert.equal(xmrSwapsOffered(false, readXmrPool(OPEN_POOLS, OPEN_INBOUND)), false)
})

test('a pool that is not Available, or a halted chain, hides XMR even when the flag is on', () => {
  assert.equal(xmrSwapsOffered(true, readXmrPool([{ asset: 'XMR.XMR', status: 'Staged' }], OPEN_INBOUND)), false)
  assert.equal(xmrSwapsOffered(true, readXmrPool([{ asset: 'BTC.BTC', status: 'Available' }], OPEN_INBOUND)), false)
  assert.equal(xmrSwapsOffered(true, readXmrPool(OPEN_POOLS, [{ chain: 'XMR', halted: true }])), false)
  assert.equal(xmrSwapsOffered(true, readXmrPool(OPEN_POOLS, [{ chain: 'XMR', halted: 'true' }])), false)
  assert.equal(xmrSwapsOffered(true, readXmrPool(OPEN_POOLS, OPEN_INBOUND, { HALTXMRCHAIN: 1 })), false)
  assert.equal(xmrSwapsOffered(true, readXmrPool(OPEN_POOLS, OPEN_INBOUND, { HALTXMRTRADING: 1 })), false)
  assert.equal(xmrSwapsOffered(true, readXmrPool(OPEN_POOLS, OPEN_INBOUND)), true)
  const shown = withoutXmr([{ identifier: 'XMR.XMR', chain: 'XMR', ticker: 'XMR' }], true)
  assert.equal(shown.length, 1)
  assert.equal(syntheticXmrAsset().decimals, 8)
  assert.equal(syntheticXmrAsset().identifier, 'XMR.XMR')
})

test('XMR quotes use 1e8 base units and the same THORChain affiliate pair', () => {
  assert.equal(amountToThorBase('1.5'), '150000000')
  assert.equal(amountToThorBase('0.00000001'), '1')
  assert.equal(amountToThorBase('1.123456789'), null)
  assert.equal(amountToThorBase('0'), null)

  const previous = {
    name: process.env.AFFILIATE_THOR_NAME,
    bps: process.env.AFFILIATE_THOR_BPS
  }
  process.env.AFFILIATE_THOR_NAME = 'thorname'
  process.env.AFFILIATE_THOR_BPS = '5'
  try {
    const buying = buildXmrQuoteRequest({
      sellAsset: 'BTC.BTC',
      buyAsset: 'XMR.XMR',
      sellAmount: '0.1',
      destination: STANDARD,
      firm: true
    })
    assert.ok(!('error' in buying))
    if ('error' in buying) return
    assert.equal(buying.url.searchParams.get('amount'), '10000000')
    assert.equal(buying.url.searchParams.get('from_asset'), 'BTC.BTC')
    assert.equal(buying.url.searchParams.get('to_asset'), 'XMR.XMR')
    assert.equal(buying.url.searchParams.get('destination'), STANDARD)
    assert.equal(buying.url.searchParams.get('affiliate'), 'thorname')
    assert.equal(buying.url.searchParams.get('affiliate_bps'), '5')
    assert.equal(buying.url.pathname.endsWith('/thorchain/quote/swap'), true)

    const selling = buildXmrQuoteRequest({
      sellAsset: 'XMR.XMR',
      buyAsset: 'BTC.BTC',
      sellAmount: '2',
      destination: BTC,
      refundAddress: SUBADDRESS,
      firm: true
    })
    assert.ok(!('error' in selling))
    if ('error' in selling) return
    assert.equal(selling.url.searchParams.get('amount'), '200000000')
    assert.equal(selling.url.searchParams.get('refund_address'), SUBADDRESS)

    const missingRefund = buildXmrQuoteRequest({
      sellAsset: 'XMR.XMR',
      buyAsset: 'BTC.BTC',
      sellAmount: '2',
      destination: BTC,
      firm: true
    })
    assert.ok('error' in missingRefund)

    const badDestination = buildXmrQuoteRequest({
      sellAsset: 'BTC.BTC',
      buyAsset: 'XMR.XMR',
      sellAmount: '0.1',
      destination: BTC,
      firm: true
    })
    assert.ok('error' in badDestination)

    const integratedDestination = integratedAddress()
    const integratedBuy = buildXmrQuoteRequest({
      sellAsset: 'BTC.BTC',
      buyAsset: 'XMR.XMR',
      sellAmount: '0.1',
      destination: integratedDestination,
      firm: true
    })
    assert.deepEqual(integratedBuy, { error: INTEGRATED_MONERO_MESSAGE })
    assert.equal('url' in integratedBuy, false)

    const integratedRefund = buildXmrQuoteRequest({
      sellAsset: 'XMR.XMR',
      buyAsset: 'BTC.BTC',
      sellAmount: '1',
      destination: BTC,
      refundAddress: integratedDestination,
      firm: true
    })
    assert.deepEqual(integratedRefund, { error: INTEGRATED_MONERO_MESSAGE })

    const integratedPreview = buildXmrQuoteRequest({
      sellAsset: 'BTC.BTC',
      buyAsset: 'XMR.XMR',
      sellAmount: '0.1',
      destination: integratedDestination
    })
    assert.deepEqual(integratedPreview, { error: INTEGRATED_MONERO_MESSAGE })
  } finally {
    if (previous.name === undefined) delete process.env.AFFILIATE_THOR_NAME
    else process.env.AFFILIATE_THOR_NAME = previous.name
    if (previous.bps === undefined) delete process.env.AFFILIATE_THOR_BPS
    else process.env.AFFILIATE_THOR_BPS = previous.bps
  }
})

test('a THORNode quote maps into a route, and an XMR source deposit has no memo', () => {
  const mapped = routeFromThorQuote(
    {
      expected_amount_out: '150000000',
      inbound_address: 'bc1qvault',
      memo: `=:XMR.XMR:${STANDARD}:0/1/0:thorname:5`,
      expiry: 1_700_000_000,
      fees: { asset: 'XMR.XMR', affiliate: '500000', outbound: '1000000', liquidity: '2000000', slippage_bps: 12 },
      total_swap_seconds: 600,
      inbound_confirmation_blocks: 10,
      inbound_confirmation_seconds: 1200
    },
    { sellAsset: 'BTC.BTC', buyAsset: 'XMR.XMR', sellAmount: '0.1', destination: STANDARD, firm: true }
  )
  assert.ok(!('error' in mapped))
  if ('error' in mapped) return
  assert.equal(mapped.route.expectedBuyAmount, '1.5')
  assert.equal(mapped.route.providers[0], 'THORCHAIN')
  assert.equal(mapped.route.fees.find(fee => fee.type === 'affiliate')?.amount, '0.005')
  assert.equal(mapped.route.inboundConfirmationBlocks, 10)
  assert.equal(mapped.route.memo?.includes('thorname:5'), true)
  assert.equal(
    quoteAddressMismatch({
      submittedDestination: STANDARD,
      destinationAddress: STANDARD,
      memo: mapped.route.memo
    }),
    null
  )

  const sourceMemo = `=:BTC.BTC:${BTC}/${SUBADDRESS}:0:thorname:5`
  assert.equal(quoteAddressMismatch({ submittedDestination: BTC, destinationAddress: BTC, memo: sourceMemo }), null)
  const source = routeFromThorQuote(
    {
      expected_amount_out: '10000000',
      inbound_address: STANDARD,
      memo: sourceMemo,
      inbound_confirmation_blocks: 20
    },
    { sellAsset: 'XMR.XMR', buyAsset: 'BTC.BTC', sellAmount: '1', destination: BTC, refundAddress: SUBADDRESS, firm: true }
  )
  assert.ok(!('error' in source))
  if ('error' in source) return
  assert.equal(source.route.refundAddress, SUBADDRESS)

  const deposit = xmrDeposit(STANDARD, '1.00020002', 20)
  assert.ok(deposit)
  assert.equal(deposit?.memo, null)
  assert.equal(deposit?.uri, `monero:${STANDARD}?tx_amount=1.00020002`)
  assert.match(deposit?.note ?? '', /no memo/i)
  assert.match(deposit?.note ?? '', /20/)
  assert.doesNotMatch(deposit?.note ?? '', /paste the memo/i)
})

test('a private quote is chosen before the THORChain XMR path', () => {
  assert.equal(selectQuoteChannel('XMR.XMR', 'BTC.BTC', ['KYCRIP']), 'private')
  assert.equal(selectQuoteChannel('BTC.BTC', 'XMR.XMR', ['KYCRIP']), 'private')
  assert.equal(selectQuoteChannel('XMR.XMR', 'BTC.BTC', ['THORCHAIN']), 'xmr')
  assert.equal(selectQuoteChannel('BTC.BTC', 'ETH.ETH', ['THORCHAIN', 'MAYACHAIN']), 'aggregator')
})

test('the address field explains that an integrated address is not sent', () => {
  const safety = readFileSync(new URL('../src/components/address-safety.tsx', import.meta.url), 'utf8')
  const quote = readFileSync(new URL('../src/lib/xmr-quote.ts', import.meta.url), 'utf8')
  const form = readFileSync(new URL('../src/hooks/use-valid-address.ts', import.meta.url), 'utf8')
  const send = readFileSync(new URL('../src/components/send/send.tsx', import.meta.url), 'utf8')
  const client = readFileSync(new URL('../src/lib/api.ts', import.meta.url), 'utf8')
  assert.match(safety, /INTEGRATED_MONERO_MESSAGE/)
  assert.match(safety, /moneroAddressKind\(address\) === 'integrated'/)
  assert.match(quote, /moneroSwapAddressError/)
  assert.doesNotMatch(quote, /isValidMoneroAddress/)
  assert.match(form, /isSwapMoneroAddress/)
  assert.match(send, /isSwapMoneroAddress\(recipient\)/)
  assert.match(client, /moneroSwapAddressError/)
})

test('an XMR swap can be looked up by its hash on the tracker and the rescue page', () => {
  const hash = 'ab'.repeat(32)
  const snap = stagesFromNode({
    tx: { id: hash, chain: 'XMR', coins: [{ asset: 'XMR.XMR', amount: '150000000' }] },
    stages: { inbound_observed: { completed: true } },
    out_txs: [{ id: 'cd'.repeat(32), chain: 'BTC', coins: [{ asset: 'BTC.BTC', amount: '1000000' }] }]
  })
  assert.equal(snap.found, true)
  assert.equal(snap.sent?.asset, 'XMR.XMR')
  assert.equal(snap.sent?.amount, '1.5')
  assert.equal(snap.inbound?.href, `https://xmrchain.net/tx/${hash}`)

  const rescue = parseRescueInput({ hash, asset: 'XMR.XMR', destination: STANDARD })
  assert.equal(rescue.ok, true)
  if (!rescue.ok) return
  assert.equal(rescue.hint.asset, 'XMR.XMR')
  assert.equal(rescue.hint.hash, hash.toUpperCase())
})
