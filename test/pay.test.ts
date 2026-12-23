import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { keccak256 } from 'ethers'
import { encodeMoneroBase58 } from '../src/lib/monero-address.ts'
import { checkTxKey, parseTxKeys, picoToXmr, xmrToPico, type PayPublicTx } from '../src/lib/pay/check-tx-key.ts'
import {
  decodePayFragment,
  encodePayFragment,
  INTEGRATED_PAY_MESSAGE,
  payAddressError,
  paymentCovers,
  paymentUri
} from '../src/lib/pay/invoice.ts'
import { publicTxFromNode } from '../src/lib/pay/tx.ts'
import { markdownForPage } from '../src/lib/agent/markdown-pages.ts'
import { clientMessagesForPath } from '../src/i18n/client-messages.ts'
import { renderPayDocument } from '../src/lib/nojs/pay-view.ts'

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/pay/mainnet-subaddress.json', import.meta.url), 'utf8')) as PayPublicTx

const ADDRESS = '8BSmATdC5om2BwxNFBoXkUa2hN8SYKoWmDw5BBJpNEakica1nh2RHVtSBR2NZpccocVCooNmrRho21quPbzaReRHDsz8q1H'
const TXKEY = '64ad5215d1e849aa3429da7f315052ce9a196da5491257ecbf0b652ce2b3e401'
const STANDARD = '44AFFq5kSiGBoZ4NMDwYtN18obc8AemS33DBLWs3H7otXft3XjrpDtQGv7SqSsaBYBb98uNbr2VBBEt7f2wfn3RVGQBEP3A'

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

test('the published mainnet proof pays 0.2 XMR to the subaddress', () => {
  const result = checkTxKey({ tx: FIXTURE, txKey: TXKEY, address: ADDRESS })
  assert.equal('error' in result, false)
  if ('error' in result) return
  assert.equal(result.receivedPico, 200_000_000_000n)
  assert.equal(picoToXmr(result.receivedPico), '0.2')
  assert.equal(result.inPool, false)
  assert.equal(result.confirmations, FIXTURE.confirmations)
  assert.equal(paymentCovers(result.receivedPico, '0.2'), true)
  assert.equal(paymentCovers(result.receivedPico, '0.3'), false)
})

test('a bad address, a bad tx key, and the wrong amount fail closed', () => {
  assert.equal(payAddressError('4not-an-address'), 'Invalid Monero address.')
  assert.equal(payAddressError(integratedAddress()), INTEGRATED_PAY_MESSAGE)
  assert.equal(payAddressError(STANDARD), null)
  assert.equal(payAddressError(ADDRESS), null)
  assert.equal(parseTxKeys('not-a-key'), null)
  assert.equal(parseTxKeys('11'.repeat(32)), null)

  const badKey = checkTxKey({ tx: FIXTURE, txKey: '01' + '00'.repeat(31), address: ADDRESS })
  assert.equal('error' in badKey, false)
  if (!('error' in badKey)) assert.equal(badKey.receivedPico, 0n)

  const badAddress = checkTxKey({ tx: FIXTURE, txKey: TXKEY, address: STANDARD })
  assert.equal('error' in badAddress, false)
  if (!('error' in badAddress)) {
    assert.equal(badAddress.receivedPico, 0n)
    assert.equal(paymentCovers(badAddress.receivedPico, '0.2'), false)
  }

  const paid = checkTxKey({ tx: FIXTURE, txKey: TXKEY, address: ADDRESS })
  assert.equal('error' in paid, false)
  if (!('error' in paid)) assert.equal(paymentCovers(paid.receivedPico, '0.25'), false)
})

test('pay links keep the invoice in the fragment and build a monero URI', () => {
  const fragment = encodePayFragment({
    address: ADDRESS,
    amount: '0.2',
    note: 'Invoice 12',
    txid: FIXTURE.txid,
    txKey: TXKEY
  })
  assert.equal(fragment.includes(ADDRESS), true)
  const decoded = decodePayFragment(`#${fragment}`)
  assert.equal(decoded.address, ADDRESS)
  assert.equal(decoded.amount, '0.2')
  assert.equal(decoded.note, 'Invoice 12')
  assert.equal(decoded.txid, FIXTURE.txid)
  assert.equal(decoded.txKey, TXKEY)
  assert.equal(paymentUri(ADDRESS, '0.2', 'Invoice 12'), `monero:${ADDRESS}?tx_amount=0.2&tx_description=Invoice+12`)
  assert.equal(xmrToPico('0.2'), 200_000_000_000n)
})

test('the public tx parser keeps only the fields the browser check needs', () => {
  const parsed = publicTxFromNode(FIXTURE.txid, {
    tx_hash: FIXTURE.txid,
    in_pool: false,
    confirmations: 12,
    block_height: FIXTURE.blockHeight,
    as_json: JSON.stringify({
      version: FIXTURE.version,
      unlock_time: FIXTURE.unlockTime,
      extra: FIXTURE.extra,
      vout: FIXTURE.vout,
      rct_signatures: { type: FIXTURE.rctType, ecdhInfo: FIXTURE.ecdhInfo, outPk: FIXTURE.outPk }
    })
  })
  assert.ok(parsed)
  assert.equal(parsed?.confirmations, 12)
  assert.equal(parsed?.outPk.length, 2)
})

test('the pay page is linked, explained without JavaScript, and does not log proofs', async () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
  assert.match(read('src/app/sitemap.ts'), /\/pay/)
  assert.match(read('src/components/footer/footer.tsx'), /href: '\/pay'/)
  assert.match(read('src/components/global-menu/global-menu.tsx'), /href: '\/pay'/)
  assert.match(read('src/app/pay/page.tsx'), /\/nojs\/pay/)
  assert.match(read('src/components/pay/pay-panel.tsx'), /\/api\/pay\/tx/)
  assert.equal(read('src/components/pay/pay-panel.tsx').includes('txKey'), true)
  assert.equal(read('src/app/api/pay/tx/route.ts').includes('tx_key'), true)
  assert.equal(read('src/app/api/pay/tx/route.ts').includes('console.'), false)
  assert.equal(read('src/lib/pay/tx.ts').includes('console.'), false)
  const html = renderPayDocument({ theme: 'forest' })
  assert.match(html, /check_tx_key/)
  assert.match(html, /seed phrase/)
  assert.match(html, /#/)
  const md = await markdownForPage('/pay')
  assert.match(md ?? '', /\/nojs\/pay/)
  const picked = clientMessagesForPath('/pay', { menu: {}, header: {}, onion: {}, announcement: {}, footer: {}, wallet: {}, home: {}, common: {}, tx: {}, tor: {}, install: {}, xmr: {}, fortune: {}, receipt: {}, swap: {}, pay: { title: 'Pay' } })
  assert.equal('pay' in picked, true)
})
