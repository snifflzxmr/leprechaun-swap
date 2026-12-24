import assert from 'node:assert/strict'
import test from 'node:test'
import { buildChainStatus } from '../src/lib/chain-status.ts'
import { validateRoutedAddresses } from '../src/lib/routed-address.ts'
import {
  advanceRoutedSession,
  clearRoutedSession,
  loadRoutedSession,
  saveRoutedSession,
  sessionFromQuote,
  type SessionStorageLike
} from '../src/lib/routed-session.ts'
import {
  candidateBridges,
  candidatePrivatePaths,
  discoverRoutedQuote,
  hop2SellAmount,
  isExcludedBridge,
  type HopQuote,
  type HopQuoteRequest
} from '../src/lib/routed-swap.ts'

const BTC = 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh'
const TAPROOT = 'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0'
const MAYA = 'maya10sy79jhw9hw9sqwdgu0k4mw4qawzl7czewzs47'
const THOR = 'thor1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqnrql8a'

const ASSETS = [
  { identifier: 'THOR.RUNE', chain: 'THOR', ticker: 'RUNE', providers: ['THORCHAIN'] },
  { identifier: 'MAYA.CACAO', chain: 'MAYA', ticker: 'CACAO', providers: ['MAYACHAIN'] },
  { identifier: 'BTC.BTC', chain: 'BTC', ticker: 'BTC', providers: ['THORCHAIN', 'MAYACHAIN'] },
  { identifier: 'ETH.ETH', chain: 'ETH', ticker: 'ETH', providers: ['THORCHAIN', 'MAYACHAIN'] },
  { identifier: 'ARB.ETH', chain: 'ARB', ticker: 'ETH', providers: ['THORCHAIN', 'MAYACHAIN'] },
  { identifier: 'LTC.LTC', chain: 'LTC', ticker: 'LTC', providers: ['THORCHAIN'] },
  { identifier: 'ADA.ADA', chain: 'ADA', ticker: 'ADA', providers: ['MAYACHAIN'] },
  { identifier: 'ZEC.ZEC', chain: 'ZEC', ticker: 'ZEC', providers: ['THORCHAIN', 'MAYACHAIN'] }
]

function hop(partial: Partial<HopQuote> & Pick<HopQuote, 'sellAsset' | 'buyAsset' | 'sellAmount' | 'expectedBuyAmount' | 'providers'>): HopQuote {
  return { estimatedTime: { total: 600 }, fees: [{ type: 'outbound', amount: '0.000018', asset: partial.buyAsset }], ...partial }
}

function memory(): SessionStorageLike {
  const data = new Map<string, string>()
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
    removeItem: key => {
      data.delete(key)
    }
  }
}

const MAYA_THOR_HALTED = buildChainStatus({
  thorMimir: {},
  mayaMimir: { HALTTHORTRADING: 1, HALTETHTRADING: 1, HALTARBTRADING: 1 },
  thorInbound: [
    { chain: 'BTC', halted: false },
    { chain: 'ETH', halted: false },
    { chain: 'ARB', halted: false }
  ],
  mayaInbound: [
    { chain: 'THOR', halted: true },
    { chain: 'BTC', halted: false },
    { chain: 'ETH', halted: true },
    { chain: 'ARB', halted: true }
  ]
})

test('ZEC is never a bridge candidate', () => {
  assert.equal(isExcludedBridge('ZEC.ZEC'), true)
  const bridges = candidateBridges('THOR.RUNE', 'MAYA.CACAO', ASSETS, MAYA_THOR_HALTED)
  assert.equal(bridges.includes('ZEC.ZEC'), false)
  assert.equal(bridges[0], 'BTC.BTC')
})

test('halted Maya ETH and ARB are skipped while BTC stays open', () => {
  const bridges = candidateBridges('THOR.RUNE', 'MAYA.CACAO', ASSETS, MAYA_THOR_HALTED)
  assert.equal(bridges.includes('ETH.ETH'), false)
  assert.equal(bridges.includes('ARB.ETH'), false)
  assert.equal(bridges[0], 'BTC.BTC')
})

test('RUNE to CACAO routes through BTC when Maya THOR trading is halted', async () => {
  const calls: HopQuoteRequest[] = []
  const result = await discoverRoutedQuote({
    sellAsset: 'THOR.RUNE',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '20',
    sellTicker: 'RUNE',
    buyTicker: 'CACAO',
    assets: ASSETS,
    status: MAYA_THOR_HALTED,
    quoteHop: async request => {
      calls.push(request)
      if (request.sellAsset === 'THOR.RUNE' && request.buyAsset === 'MAYA.CACAO') {
        throw new Error("failed to simulate swap: trading is halted, can't process swap")
      }
      if (request.buyAsset === 'ZEC.ZEC' || request.sellAsset === 'ZEC.ZEC') {
        throw new Error('ZEC must not be quoted')
      }
      if (request.sellAsset === 'THOR.RUNE' && request.buyAsset === 'BTC.BTC') {
        return hop({
          sellAsset: request.sellAsset,
          buyAsset: request.buyAsset,
          sellAmount: request.sellAmount,
          expectedBuyAmount: '0.00017929',
          providers: ['THORCHAIN']
        })
      }
      if (request.sellAsset === 'BTC.BTC' && request.buyAsset === 'MAYA.CACAO') {
        return hop({
          sellAsset: request.sellAsset,
          buyAsset: request.buyAsset,
          sellAmount: request.sellAmount,
          expectedBuyAmount: '109.82',
          providers: ['MAYACHAIN']
        })
      }
      throw new Error(`unexpected hop ${request.sellAsset} -> ${request.buyAsset}`)
    }
  })

  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.quote.bridgeAsset, 'BTC.BTC')
  assert.deepEqual(result.quote.path, ['RUNE', 'BTC', 'CACAO'])
  assert.equal(result.quote.hop1Protocol, 'thor')
  assert.equal(result.quote.hop2Protocol, 'maya')
  assert.equal(result.quote.expectedBuyAmount, '109.82')
  assert.equal(calls.some(call => call.sellAsset.includes('ZEC') || call.buyAsset.includes('ZEC')), false)
  assert.equal(calls[1]?.sellAmount, '0.00017929')
})

test('a halted BTC bridge is skipped and the next open bridge is used', async () => {
  const status = buildChainStatus({
    thorMimir: {},
    mayaMimir: { HALTTHORTRADING: 1, HALTBTCTRADING: 1 },
    thorInbound: [
      { chain: 'BTC', halted: true },
      { chain: 'ETH', halted: false }
    ],
    mayaInbound: [
      { chain: 'THOR', halted: true },
      { chain: 'BTC', halted: true },
      { chain: 'ETH', halted: false }
    ]
  })
  const result = await discoverRoutedQuote({
    sellAsset: 'THOR.RUNE',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '20',
    assets: ASSETS,
    status,
    quoteHop: async request => {
      if (request.buyAsset === 'BTC.BTC' || request.sellAsset === 'BTC.BTC') throw new Error('BTC halted')
      if (request.sellAsset === 'THOR.RUNE' && request.buyAsset === 'ETH.ETH') {
        return hop({ ...request, expectedBuyAmount: '0.01', providers: ['THORCHAIN'] })
      }
      if (request.sellAsset === 'ETH.ETH' && request.buyAsset === 'MAYA.CACAO') {
        return hop({ ...request, expectedBuyAmount: '80', providers: ['MAYACHAIN'] })
      }
      throw new Error('nope')
    }
  })
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.quote.bridgeAsset, 'ETH.ETH')
})

test('hop 1 below the minimum returns an actionable amount', async () => {
  const result = await discoverRoutedQuote({
    sellAsset: 'THOR.RUNE',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '1',
    sellTicker: 'RUNE',
    assets: ASSETS,
    status: MAYA_THOR_HALTED,
    quoteHop: async request => {
      if (request.sellAsset === 'THOR.RUNE') {
        throw new Error('amount less than min swap amount (recommended_min_amount_in: 861373029): invalid request')
      }
      throw new Error('hop 2 should not run')
    }
  })
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.hop, 1)
  assert.match(result.error, /at least 8\.6137 RUNE/)
})

test('hop 2 dust after a small hop 1 output asks for a larger sell amount', async () => {
  const result = await discoverRoutedQuote({
    sellAsset: 'THOR.RUNE',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '9',
    sellTicker: 'RUNE',
    assets: ASSETS,
    status: MAYA_THOR_HALTED,
    quoteHop: async request => {
      if (request.buyAsset === 'BTC.BTC') {
        return hop({ ...request, expectedBuyAmount: '0.00006', providers: ['THORCHAIN'] })
      }
      throw new Error('amount less than dust threshold')
    }
  })
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.hop, 2)
  assert.match(result.error, /below the second hop minimum/)
  assert.match(result.error, /Increase the RUNE amount/)
})

const NO_SHARED_BRIDGE = buildChainStatus({
  thorMimir: { HALTBTCTRADING: 1 },
  mayaMimir: { HALTTHORTRADING: 1, HALTETHTRADING: 1, HALTARBTRADING: 1 },
  thorInbound: [
    { chain: 'BTC', halted: true },
    { chain: 'ETH', halted: false },
    { chain: 'LTC', halted: false }
  ],
  mayaInbound: [
    { chain: 'THOR', halted: true },
    { chain: 'BTC', halted: false },
    { chain: 'ETH', halted: true },
    { chain: 'ADA', halted: false }
  ]
})

test('private fallback paths never include ZEC', () => {
  const paths = candidatePrivatePaths('THOR.RUNE', 'MAYA.CACAO', ASSETS, NO_SHARED_BRIDGE)
  assert.equal(paths.some(path => path.some(id => id.includes('ZEC'))), false)
  assert.equal(paths.some(path => path.includes('LTC.LTC') && path.includes('BTC.BTC')), true)
})

test('when no shared bridge is open a Private A/A fallback is quoted', async () => {
  const result = await discoverRoutedQuote({
    sellAsset: 'THOR.RUNE',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '25',
    sellTicker: 'RUNE',
    buyTicker: 'CACAO',
    assets: ASSETS,
    status: NO_SHARED_BRIDGE,
    quoteHop: async request => {
      if (request.sellAsset.includes('ZEC') || request.buyAsset.includes('ZEC')) throw new Error('ZEC must not be quoted')
      if (request.sellAsset === 'THOR.RUNE' && request.buyAsset === 'LTC.LTC') {
        return hop({ ...request, expectedBuyAmount: '0.27', providers: ['THORCHAIN'] })
      }
      if (request.sellAsset === 'THOR.RUNE' && request.buyAsset === 'ETH.ETH') {
        return hop({ ...request, expectedBuyAmount: '0.0075', providers: ['THORCHAIN'] })
      }
      if (request.sellAsset === 'BTC.BTC' && request.buyAsset === 'MAYA.CACAO') {
        return hop({ ...request, expectedBuyAmount: '140', providers: ['MAYACHAIN'] })
      }
      if (request.sellAsset === 'ADA.ADA' && request.buyAsset === 'MAYA.CACAO') {
        return hop({ ...request, expectedBuyAmount: '90', providers: ['MAYACHAIN'] })
      }
      throw new Error(`unexpected hop ${request.sellAsset} -> ${request.buyAsset}`)
    },
    quotePrivate: async request => {
      if (request.sellAsset.includes('ZEC') || request.buyAsset.includes('ZEC')) throw new Error('ZEC must not be quoted')
      if (request.buyAsset === 'BTC.BTC') {
        return hop({
          ...request,
          expectedBuyAmount: request.sellAsset === 'LTC.LTC' ? '0.00024' : '0.00023',
          providers: ['KYCRIP'],
          privateHop: { provider: 'SageSwap', engine: 'sageswap', kyc: 'A', logPolicy: 'A', floating: true }
        })
      }
      if (request.buyAsset === 'ADA.ADA') {
        return hop({
          ...request,
          expectedBuyAmount: '80',
          providers: ['KYCRIP'],
          privateHop: { provider: 'Pegasusswap', engine: 'pegasusswap', kyc: 'A', logPolicy: 'A', floating: true }
        })
      }
      throw new Error('no private route')
    }
  })
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.quote.usesPrivate, true)
  assert.equal(result.quote.path[0], 'RUNE')
  assert.equal(result.quote.path[result.quote.path.length - 1], 'CACAO')
  assert.equal(result.quote.hop2Protocol, 'private')
})

test('a Private hop below its minimum asks for a larger input amount', async () => {
  const result = await discoverRoutedQuote({
    sellAsset: 'THOR.RUNE',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '20',
    sellTicker: 'RUNE',
    buyTicker: 'CACAO',
    assets: ASSETS,
    status: NO_SHARED_BRIDGE,
    quoteHop: async request => {
      if (request.sellAsset === 'THOR.RUNE' && request.buyAsset === 'LTC.LTC') {
        return hop({ ...request, expectedBuyAmount: '0.21', providers: ['THORCHAIN'] })
      }
      if (request.sellAsset === 'THOR.RUNE' && request.buyAsset === 'ETH.ETH') {
        return hop({ ...request, expectedBuyAmount: '0.006', providers: ['THORCHAIN'] })
      }
      throw new Error('trading is halted')
    },
    quotePrivate: async () => {
      throw new Error('Amount is below the minimum of 0.25')
    }
  })
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.match(result.error, /at least/)
  assert.match(result.error, /RUNE/)
  assert.match(result.error, /Private hop/)
})

test('when every shared bridge is halted the discovery reports no open bridge', async () => {
  const status = buildChainStatus({
    thorMimir: { HALTBTCTRADING: 1 },
    mayaMimir: { HALTTHORTRADING: 1, HALTETHTRADING: 1, HALTARBTRADING: 1 },
    thorInbound: [
      { chain: 'BTC', halted: true },
      { chain: 'ETH', halted: false }
    ],
    mayaInbound: [
      { chain: 'THOR', halted: true },
      { chain: 'BTC', halted: false },
      { chain: 'ETH', halted: true }
    ]
  })
  const result = await discoverRoutedQuote({
    sellAsset: 'THOR.RUNE',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '20',
    assets: ASSETS,
    status,
    quoteHop: async () => {
      throw new Error('should not quote a halted bridge')
    }
  })
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.error, 'No open bridge is available for this pair right now.')
})

test('when no bridge quotes the discovery falls back to no route', async () => {
  const result = await discoverRoutedQuote({
    sellAsset: 'THOR.RUNE',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '20',
    assets: ASSETS,
    status: MAYA_THOR_HALTED,
    quoteHop: async () => {
      throw new Error('trading is halted')
    }
  })
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.error, 'No route is available for this pair right now.')
})

test('ZEC on either side is refused before any hop is quoted', async () => {
  let quoted = false
  const result = await discoverRoutedQuote({
    sellAsset: 'ZEC.ZEC',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '1',
    assets: ASSETS,
    quoteHop: async () => {
      quoted = true
      throw new Error('should not quote')
    }
  })
  assert.equal(quoted, false)
  assert.equal(result.ok, false)
})

test('routed session persists hop 1 tracking and hop 2 re-quote amount', () => {
  const storage = memory()
  const quote = {
    kind: 'routed' as const,
    sellAsset: 'THOR.RUNE',
    buyAsset: 'MAYA.CACAO',
    sellAmount: '20',
    bridgeAsset: 'BTC.BTC',
    hop1: hop({ sellAsset: 'THOR.RUNE', buyAsset: 'BTC.BTC', sellAmount: '20', expectedBuyAmount: '0.00017929', providers: ['THORCHAIN'] }),
    hop2: hop({ sellAsset: 'BTC.BTC', buyAsset: 'MAYA.CACAO', sellAmount: '0.00017929', expectedBuyAmount: '109.82', providers: ['MAYACHAIN'] }),
    hop1Protocol: 'thor' as const,
    hop2Protocol: 'maya' as const,
    expectedBuyAmount: '109.82',
    estimatedSeconds: 1800,
    path: ['RUNE', 'BTC', 'CACAO'] as [string, string, string]
  }
  const started = sessionFromQuote(quote, { id: 'r1', sellTicker: 'RUNE', buyTicker: 'CACAO', bridgeTicker: 'BTC' })
  saveRoutedSession(started, storage)
  const loaded = loadRoutedSession(storage)
  assert.equal(loaded?.step, 'setup')
  assert.equal(loaded?.bridgeAsset, 'BTC.BTC')

  const tracking = advanceRoutedSession(loaded!, {
    step: 'hop1-tracking',
    intermediateAddress: BTC,
    destinationAddress: MAYA,
    hop1TxUid: 'tx1'
  })
  saveRoutedSession(tracking, storage)
  assert.equal(loadRoutedSession(storage)?.step, 'hop1-tracking')

  const hop2 = advanceRoutedSession(loadRoutedSession(storage)!, {
    step: 'hop2',
    hop2Amount: hop2SellAmount('0.00018001', tracking.hop1ExpectedOut)
  })
  saveRoutedSession(hop2, storage)
  const resumed = loadRoutedSession(storage)
  assert.equal(resumed?.step, 'hop2')
  assert.equal(resumed?.hop2Amount, '0.00018001')
  assert.equal(hop2SellAmount(undefined, resumed!.hop1ExpectedOut), '0.00017929')

  clearRoutedSession(storage)
  assert.equal(loadRoutedSession(storage), undefined)
})

test('a stored ZEC session is discarded', () => {
  const storage = memory()
  storage.setItem(
    'ls-routed-swap',
    JSON.stringify({
      id: 'z',
      sellAsset: 'ZEC.ZEC',
      buyAsset: 'MAYA.CACAO',
      sellAmount: '1',
      bridgeAsset: 'BTC.BTC',
      hop1Protocol: 'thor',
      hop2Protocol: 'maya',
      hop2Amount: '1',
      hop1ExpectedOut: '1',
      expectedBuyAmount: '1',
      step: 'hop1',
      createdAt: 1
    })
  )
  assert.equal(loadRoutedSession(storage), undefined)
})

test('bridge and destination addresses are validated before a routed swap starts', () => {
  assert.deepEqual(
    validateRoutedAddresses({
      intermediateAddress: BTC,
      destinationAddress: MAYA,
      bridgeAsset: 'BTC.BTC',
      buyAsset: 'MAYA.CACAO',
      hop2Protocol: 'maya'
    }),
    {}
  )
  assert.equal(
    validateRoutedAddresses({
      intermediateAddress: 'not-an-address',
      destinationAddress: MAYA,
      bridgeAsset: 'BTC.BTC',
      buyAsset: 'MAYA.CACAO',
      hop2Protocol: 'maya'
    }).intermediate,
    'invalid'
  )
  assert.equal(
    validateRoutedAddresses({
      intermediateAddress: BTC,
      destinationAddress: THOR,
      bridgeAsset: 'BTC.BTC',
      buyAsset: 'MAYA.CACAO',
      hop2Protocol: 'maya'
    }).destination,
    'invalid'
  )
  assert.equal(
    validateRoutedAddresses({
      intermediateAddress: TAPROOT,
      destinationAddress: MAYA,
      bridgeAsset: 'BTC.BTC',
      buyAsset: 'MAYA.CACAO',
      hop2Protocol: 'maya'
    }).intermediate,
    'taproot'
  )
})
