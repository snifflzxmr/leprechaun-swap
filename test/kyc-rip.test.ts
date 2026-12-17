import assert from 'node:assert/strict'
import test from 'node:test'
import {
  catalogueFromCurrencies,
  depositStepAfterPoll,
  estimateQuery,
  filterPrivateRoutes,
  isNoKycNoLog,
  mapCurrency,
  mapPrivateStatus,
  pairFromIdentifier,
  partnerKeyHeader,
  presentPrivateOrder,
  privateDepositDetected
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
  const zano = mapCurrency({ ticker: 'zano', network: 'Mainnet', name: 'Zano', memo: false })
  assert.equal(zano.asset?.identifier, 'ZANO.ZANO')
  assert.equal(zano.asset?.ticker, 'ZANO')
  assert.equal(zano.asset?.decimals, 12)
  assert.equal(zano.asset?.network, 'Mainnet')
  assert.equal(zano.asset?.logoURI, '/networks/zano.svg')
  assert.equal(zano.asset?.memo, false)
  assert.equal(mapCurrency({ ticker: 'zano', network: 'Ethereum' }).asset, undefined)
  assert.equal(mapCurrency({ ticker: 'FUSD', network: 'ZANO', name: 'Freedom Dollar (Zano)' }).asset, undefined)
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
  assert.deepEqual(pairFromIdentifier('ZANO.ZANO'), { ticker: 'zano', network: 'Mainnet' })
  assert.equal(pairFromIdentifier('ZANO.FUSD'), null)
  assert.equal(pairFromIdentifier('ETH.ZANO-0xabc'), null)
  assert.equal(pairFromIdentifier('TON.TON'), null)
  assert.equal(pairFromIdentifier('TON.GRAM'), null)
  assert.equal(pairFromIdentifier('TON.USDT-EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs'), null)
  assert.equal(pairFromIdentifier('ETH.TON-0x582d872a1b094fc48f5de31d3b73f2d9be47def1'), null)
  assert.equal(pairFromIdentifier('BSC.GRAM-0x76a797a59ba2df87069a739a8c9d4b1f0d4c0c0c'), null)
})

const SOL_ADDRESS = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU'
const SOL_SIG = '5'.repeat(88)
const HEX_TX = 'ab'.repeat(32)

// What /api/private/status sends after mapping a raw kyc.rip order.
function statusPayload(record: Record<string, unknown>) {
  const tracking = presentPrivateOrder(record)
  return {
    status: tracking.status,
    depositSeen: tracking.depositSeen,
    hash: tracking.depositSeen ? tracking.hash : undefined,
    depositAmount: record.depositAmount,
    depositMemo: record.depositMemo,
    depositAddress: record.depositAddress
  }
}

test('status names from the response map onto the swap statuses', () => {
  assert.equal(mapPrivateStatus('WAITING').status, 'not_started')
  assert.equal(mapPrivateStatus('WAITING').depositSeen, false)
  assert.equal(mapPrivateStatus('WAITING').label, 'waiting for deposit')
  assert.equal(mapPrivateStatus('waiting').label, 'waiting for deposit')
  assert.equal(mapPrivateStatus('CONFIRMING').view, 'confirming')
  assert.equal(mapPrivateStatus('CONFIRMING').depositSeen, true)
  assert.equal(mapPrivateStatus('CONFIRMING').label, 'payment detected')
  assert.equal(mapPrivateStatus('confirming').label, 'payment detected')
  assert.equal(mapPrivateStatus('EXCHANGING').status, 'swapping')
  assert.equal(mapPrivateStatus('EXCHANGING').depositSeen, true)
  assert.equal(mapPrivateStatus('SENDING').status, 'swapping')
  assert.equal(mapPrivateStatus('FINISHED').status, 'completed')
  assert.equal(mapPrivateStatus('REFUNDED').status, 'refunded')
  assert.equal(mapPrivateStatus('REFUNDED').depositSeen, true)
  assert.equal(mapPrivateStatus('EXPIRED').status, 'expired')
  assert.equal(mapPrivateStatus('EXPIRED').depositSeen, false)
  assert.equal(mapPrivateStatus('FAILED').depositSeen, false)
  assert.equal(mapPrivateStatus('NOPE').status, 'not_started')
  assert.equal(mapPrivateStatus('NOPE').label, 'waiting for deposit')
  assert.equal(mapPrivateStatus('NOPE').depositSeen, false)
})

test('each kyc.rip status, and unknown ones, keep or leave the deposit step', () => {
  const fresh = {
    id: 'ord-1',
    fromTicker: 'SOL',
    toTicker: 'XMR',
    fromAmount: 1.25,
    depositAmount: 1.25,
    depositAddress: SOL_ADDRESS,
    depositMemo: '482193'
  }
  const expectWaiting = ['WAITING', 'waiting', 'NEW', 'new', 'CREATED', 'created', 'PENDING', 'pending', 'NOPE', '', '  ']
  for (const status of expectWaiting) {
    const tracking = presentPrivateOrder({ ...fresh, status })
    assert.equal(tracking.label, 'waiting for deposit', status)
    assert.equal(tracking.depositSeen, false, status)
    assert.equal(tracking.hash, undefined, status)
    assert.equal(depositStepAfterPoll({ ok: true, body: statusPayload({ ...fresh, status }) }), 'visible', status)
    assert.equal(privateDepositDetected(tracking.status), false, status)
  }
  for (const status of [undefined, null, 0, { state: 'pending' }]) {
    const tracking = presentPrivateOrder({ ...fresh, status })
    assert.equal(tracking.label, 'waiting for deposit')
    assert.equal(depositStepAfterPoll({ ok: true, body: statusPayload({ ...fresh, status }) }), 'visible')
  }

  const confirming = presentPrivateOrder({ ...fresh, status: 'CONFIRMING' })
  assert.equal(confirming.label, 'payment detected')
  assert.equal(confirming.view, 'confirming')
  assert.equal(depositStepAfterPoll({ ok: true, body: statusPayload({ ...fresh, status: 'CONFIRMING' }) }), 'detected')

  for (const status of ['EXCHANGING', 'SENDING']) {
    const tracking = presentPrivateOrder({ ...fresh, status })
    assert.equal(tracking.label, 'swapping', status)
    assert.equal(tracking.depositSeen, true, status)
    assert.equal(depositStepAfterPoll({ ok: true, body: statusPayload({ ...fresh, status }) }), 'detected', status)
  }
  assert.equal(presentPrivateOrder({ ...fresh, status: 'FINISHED' }).label, 'completed')
  assert.equal(depositStepAfterPoll({ ok: true, body: statusPayload({ ...fresh, status: 'FINISHED' }) }), 'detected')
  assert.equal(presentPrivateOrder({ ...fresh, status: 'REFUNDED' }).label, 'refunded')
  assert.equal(depositStepAfterPoll({ ok: true, body: statusPayload({ ...fresh, status: 'REFUNDED' }) }), 'detected')
  assert.equal(depositStepAfterPoll({ ok: true, body: statusPayload({ ...fresh, status: 'FAILED' }) }), 'terminal')
  assert.equal(depositStepAfterPoll({ ok: true, body: statusPayload({ ...fresh, status: 'EXPIRED' }) }), 'terminal')
  assert.equal(privateDepositDetected('failed'), false)
  assert.equal(privateDepositDetected('expired'), false)
  assert.equal(privateDepositDetected('not_started'), false)
})

test('a fresh SOL deposit order with no payment keeps the address up, including on the first poll', () => {
  const created = {
    id: 'sol-xmr-1',
    status: 'WAITING',
    engine: 'houdini',
    provider: 'FromQuote',
    fromTicker: 'SOL',
    toTicker: 'XMR',
    fromAmount: 2,
    toAmount: 0.4,
    depositAmount: 2,
    depositAmountExact: '2.000000000',
    depositAddress: SOL_ADDRESS,
    depositMemo: '88442211',
    // Echoes of fields that exist the moment the order is created. None of them is a deposit.
    txIn: '2',
    tx_in: SOL_ADDRESS
  }
  const tracking = presentPrivateOrder(created)
  assert.equal(tracking.label, 'waiting for deposit')
  assert.equal(tracking.status, 'not_started')
  assert.equal(tracking.detail, 'awaiting')
  assert.equal(tracking.depositSeen, false)
  assert.equal(tracking.hash, undefined)
  assert.equal(depositStepAfterPoll({ ok: true, body: statusPayload(created) }), 'visible')

  const memoAsTx = presentPrivateOrder({ ...created, txIn: created.depositMemo })
  assert.equal(memoAsTx.depositSeen, false)
  assert.equal(memoAsTx.hash, undefined)

  const addressAsTx = presentPrivateOrder({ ...created, txIn: SOL_ADDRESS })
  assert.equal(addressAsTx.label, 'waiting for deposit')

  // The create-order response has the deposit address and no swap status. It must not
  // count as a payment, and neither does the old status payload that mapped WAITING to pending.
  const orderResponse = {
    routes: [{ inboundAddress: SOL_ADDRESS, sellAmount: '2', memo: '88442211', pending: true, meta: { private: { tradeId: 'sol-xmr-1' } } }]
  }
  assert.equal(depositStepAfterPoll({ ok: true, body: orderResponse }), 'unchanged')
  assert.equal(depositStepAfterPoll({ ok: true, body: { status: 'pending', hash: '2', depositAmount: '2', depositMemo: '88442211' } }), 'visible')
})

test('a real inbound transaction is the only field that counts as a deposit before CONFIRMING', () => {
  const base = { status: 'WAITING', depositAddress: SOL_ADDRESS, depositAmount: '1.5', depositMemo: '42', fromTicker: 'SOL' }
  const sol = presentPrivateOrder({ ...base, txIn: SOL_SIG })
  assert.equal(sol.label, 'payment detected')
  assert.equal(sol.hash, SOL_SIG)
  assert.equal(depositStepAfterPoll({ ok: true, body: statusPayload({ ...base, txIn: SOL_SIG }) }), 'detected')

  const hex = presentPrivateOrder({ ...base, txIn: HEX_TX })
  assert.equal(hex.depositSeen, true)
  assert.equal(hex.hash, HEX_TX)

  // A memo that happens to look like a tx id is still the memo, not a payment.
  const memo = 'cd'.repeat(32)
  const echoed = presentPrivateOrder({ ...base, depositMemo: memo, txIn: memo })
  assert.equal(echoed.label, 'waiting for deposit')
  assert.equal(echoed.hash, undefined)
})

test('an unknown status or a failed status fetch does not hide the deposit step', () => {
  assert.equal(depositStepAfterPoll({ ok: false, body: null }), 'unchanged')
  assert.equal(depositStepAfterPoll({ ok: false, body: { status: 'pending', depositSeen: true, hash: SOL_SIG } }), 'unchanged')
  assert.equal(depositStepAfterPoll({ ok: true, body: null }), 'unchanged')
  assert.equal(depositStepAfterPoll({ ok: true, body: { error: 'The private order could not be checked.' } }), 'unchanged')
  assert.equal(depositStepAfterPoll({ ok: true, body: { status: 'banana' } }), 'unchanged')
  assert.equal(depositStepAfterPoll({ ok: true, body: { status: 'new', depositAmount: '3', depositMemo: '9' } }), 'unchanged')
  assert.equal(depositStepAfterPoll({ ok: true, body: {} }), 'unchanged')
  // depositSeen must be boolean true. A string or a missing flag leaves the QR up.
  assert.equal(depositStepAfterPoll({ ok: true, body: { status: 'pending', depositSeen: 'true', hash: SOL_SIG } }), 'visible')
  assert.equal(depositStepAfterPoll({ ok: true, body: { status: 'not_started', depositSeen: false, hash: '1.25', depositMemo: '9' } }), 'visible')
})

test('the partner key header is sent only when the server env var is set', () => {
  assert.deepEqual(partnerKeyHeader(undefined), {})
  assert.deepEqual(partnerKeyHeader('   '), {})
  assert.deepEqual(partnerKeyHeader('test-partner-key'), { 'X-Api-Key': 'test-partner-key' })
  assert.equal('authorization' in partnerKeyHeader('test-partner-key'), false)
})

test('native TON and gram on TON stay out of the private catalogue', () => {
  const ton = mapCurrency({ ticker: 'ton', network: 'Mainnet', name: 'Gram (prev. Toncoin)', memo: true, popular: true })
  assert.equal(ton.asset, undefined)
  assert.equal(ton.mark, undefined)
  const gram = mapCurrency({ ticker: 'gram', network: 'TON', name: 'Gram (prev. TON/Toncoin)', memo: true })
  assert.equal(gram.asset, undefined)
  assert.equal(gram.mark, undefined)
  const tonAlias = mapCurrency({ ticker: 'TON', network: 'TON', name: 'Toncoin', memo: true })
  assert.equal(tonAlias.asset, undefined)
  assert.equal(tonAlias.mark, undefined)
  const wrapped = mapCurrency({ ticker: 'ton', network: 'Ethereum', name: 'Toncoin (ERC20)', popular: true })
  assert.equal(wrapped.asset, undefined)
  assert.equal(wrapped.mark, undefined)
  const gramBsc = mapCurrency({ ticker: 'GRAM', network: 'BSC', name: 'Gram (prev. Toncoin)' })
  assert.equal(gramBsc.asset, undefined)
  assert.equal(gramBsc.mark, undefined)
  const usdtOnTon = mapCurrency({
    ticker: 'usdt',
    network: 'TON',
    name: 'Tether (Toncoin)',
    memo: true,
    contractAddress: 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs'
  })
  assert.equal(usdtOnTon.asset, undefined)
  assert.equal(usdtOnTon.mark, undefined)
  const catalogue = catalogueFromCurrencies([
    { ticker: 'ton', network: 'Mainnet', name: 'Gram (prev. Toncoin)', popular: true },
    { ticker: 'gram', network: 'TON', name: 'Gram (prev. TON/Toncoin)' },
    { ticker: 'TON', network: 'TON', name: 'Toncoin' },
    { ticker: 'ton', network: 'Ethereum', name: 'Toncoin (ERC20)', popular: true },
    { ticker: 'ton', network: 'BSC', name: 'Toncoin (BEP20)', popular: true },
    { ticker: 'GRAM', network: 'BSC', name: 'Gram (prev. Toncoin)' },
    { ticker: 'btc', network: 'Mainnet', name: 'Bitcoin' },
    { ticker: 'xmr', network: 'Mainnet', name: 'Monero' }
  ])
  assert.equal(catalogue.assets.some(asset => asset.identifier === 'TON.TON' || asset.ticker === 'TON' || asset.chain === 'TON'), false)
  assert.equal(catalogue.marks.some(mark => mark.chain === 'TON' || mark.ticker === 'TON' || mark.ticker === 'GRAM'), false)
  assert.equal(catalogue.assets.some(asset => asset.identifier === 'BTC.BTC'), true)
  assert.equal(catalogue.assets.some(asset => asset.identifier === 'XMR.XMR'), true)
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
