import assert from 'node:assert/strict'
import test from 'node:test'
import {
  catalogueFromCurrencies,
  estimateQuery,
  filterPrivateRoutes,
  isNoKycNoLog,
  mapCurrency,
  mapPrivateStatus,
  pairFromIdentifier,
  partnerKeyHeader
} from '../src/lib/kyc-rip-map.ts'

test('estimates always ask for no-KYC and no-logs', () => {
  const query = new URLSearchParams(estimateQuery({ from: 'btc', to: 'eth', fromNet: 'Mainnet', toNet: 'Mainnet', amount: '0.1', pin: 'FromQuote' }))
  assert.equal(query.get('kyc'), 'A')
  assert.equal(query.get('log'), 'A')
  assert.equal(query.get('from'), 'btc')
  assert.equal(query.get('pin'), 'FromQuote')
  assert.equal(query.has('ref'), false)
})

test('routes that are not no-KYC and no-logs are dropped', () => {
  const routes = [
    { provider: 'Kept', engine: 'one', kyc: 'A', log_policy: 'A', amount_to: 1 },
    { provider: 'KycB', engine: 'one', kyc: 'B', log_policy: 'A', amount_to: 2 },
    { provider: 'LogB', engine: 'one', kyc: 'A', log_policy: 'B', amount_to: 3 },
    { provider: 'Blank', engine: 'one', amount_to: 4 },
    { provider: 'Loose', engine: 'one', kyc: 'D', log_policy: 'C', amount_to: 5 }
  ]
  const kept = filterPrivateRoutes(routes)
  assert.deepEqual(kept.map(route => route.provider), ['Kept'])
  assert.equal(isNoKycNoLog(routes[0]), true)
  assert.equal(isNoKycNoLog(routes[3]), false)
})

test('currency mapping keeps XMR on Mainnet and skips unknown networks', () => {
  const xmr = mapCurrency({ ticker: 'xmr', network: 'Mainnet', name: 'Monero', memo: true })
  assert.equal(xmr.asset?.identifier, 'XMR.XMR')
  assert.equal(xmr.asset?.ticker, 'XMR')
  assert.equal(xmr.asset?.network, 'Mainnet')
  assert.equal(xmr.asset?.decimals, 12)
  assert.equal(xmr.asset?.logoURI, '/networks/xmr.svg')
  assert.equal(xmr.asset?.memo, false)
  assert.equal(xmr.mark?.ticker, 'XMR')
  const otherNet = mapCurrency({ ticker: 'xmr', network: 'Ethereum', name: 'Monero' })
  assert.equal(otherNet.asset, undefined)
  const unknown = mapCurrency({ ticker: 'abc', network: 'MadeUp', name: 'Abc' })
  assert.equal(unknown.asset, undefined)
  const btc = mapCurrency({ ticker: 'btc', network: 'Mainnet', name: 'Bitcoin', memo: false })
  assert.equal(btc.asset?.identifier, 'BTC.BTC')
  assert.equal(btc.asset?.chain, 'BTC')
  assert.equal(btc.asset?.network, 'Mainnet')
  const usdt = mapCurrency({
    ticker: 'usdt',
    network: 'Ethereum',
    name: 'Tether',
    contractAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7'
  })
  assert.equal(usdt.asset?.identifier, 'ETH.USDT-0xdac17f958d2ee523a2206206994597c13d831ec7')
  assert.equal(usdt.asset?.decimals, 6)
  assert.equal(usdt.mark?.chain, 'ETH')
})

test('identifiers map back to kyc.rip ticker and network, including XMR on Mainnet', () => {
  assert.deepEqual(pairFromIdentifier('BTC.BTC'), { ticker: 'btc', network: 'Mainnet' })
  assert.deepEqual(pairFromIdentifier('ETH.USDT-0xdac17f958d2ee523a2206206994597c13d831ec7'), { ticker: 'usdt', network: 'Ethereum' })
  assert.deepEqual(pairFromIdentifier('THOR.RUNE'), { ticker: 'rune', network: 'THOR' })
  assert.deepEqual(pairFromIdentifier('XMR.XMR'), { ticker: 'xmr', network: 'Mainnet' })
  assert.equal(pairFromIdentifier('ETH.XMR-0xabc'), null)
  assert.equal(pairFromIdentifier('XMR.BTC'), null)
})

test('status names from the response map onto the swap statuses', () => {
  assert.equal(mapPrivateStatus('WAITING')?.status, 'pending')
  assert.equal(mapPrivateStatus('CONFIRMING')?.view, 'confirming')
  assert.equal(mapPrivateStatus('EXCHANGING')?.status, 'swapping')
  assert.equal(mapPrivateStatus('FINISHED')?.status, 'completed')
  assert.equal(mapPrivateStatus('REFUNDED')?.status, 'refunded')
  assert.equal(mapPrivateStatus('EXPIRED')?.status, 'expired')
  assert.equal(mapPrivateStatus('NOPE'), undefined)
})

test('the partner key header is sent only when the server env var is set', () => {
  assert.deepEqual(partnerKeyHeader(undefined), {})
  assert.deepEqual(partnerKeyHeader('   '), {})
  assert.deepEqual(partnerKeyHeader('test-partner-key'), { 'X-Api-Key': 'test-partner-key' })
  assert.equal('authorization' in partnerKeyHeader('test-partner-key'), false)
})

test('the catalogue dedupes and lists XMR once', () => {
  const catalogue = catalogueFromCurrencies([
    { ticker: 'xmr', network: 'Mainnet', name: 'Monero', popular: true },
    { ticker: 'xmr', network: 'Mainnet', name: 'Monero again' },
    { ticker: 'btc', network: 'Mainnet', name: 'Bitcoin' },
    { ticker: 'btc', network: 'Mainnet', name: 'Bitcoin again' }
  ])
  assert.equal(catalogue.assets.length, 2)
  assert.equal(catalogue.assets.filter(asset => asset.ticker === 'XMR').length, 1)
  assert.equal(catalogue.assets.some(asset => asset.ticker === 'BTC'), true)
})
