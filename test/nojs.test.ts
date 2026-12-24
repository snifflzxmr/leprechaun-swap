import assert from 'node:assert/strict'
import test from 'node:test'
import { toBech32 } from '@cosmjs/encoding'
import { Chain } from '@tcswap/core'
import { splitQuoteBodies } from '../src/lib/affiliate.ts'
import { isValidChainAddress } from '../src/lib/nojs/address.ts'
import { toNojsAsset } from '../src/lib/nojs/assets.ts'
import { SEND_EXACT, EXPIRED_TITLE, MEMO_REQUIRED, LOSS_OF_FUNDS } from '../src/lib/nojs/copy.ts'
import { escapeHtml } from '../src/lib/nojs/html.ts'
import { getObservatoryGrade, resetObservatoryGradeCache } from '../src/lib/security-scans.ts'
import { renderForm, renderQuote, renderStatus } from '../src/lib/nojs/pages.ts'
import { stagesFromNode } from '../src/lib/nojs/progress.ts'
import { decimalToBase, quoteNojsSwap, quoteRequestBody } from '../src/lib/nojs/quote.ts'
import { inboundQrSvg } from '../src/lib/nojs/qr.ts'
import type { NojsAsset } from '../src/lib/nojs/assets.ts'
import type { NojsQuoteView } from '../src/lib/nojs/quote.ts'

const sell: NojsAsset = { id: 'LTC.LTC', chain: Chain.Litecoin, ticker: 'LTC', chainLabel: 'Litecoin' }
const buy: NojsAsset = { id: 'BTC.BTC', chain: Chain.Bitcoin, ticker: 'BTC', chainLabel: 'Bitcoin' }

function sampleQuote(overrides: Partial<NojsQuoteView> = {}): NojsQuoteView {
  return {
    sell,
    buy,
    sellAmount: '0.1',
    expectedAmount: '0.00006526',
    minimumAmount: '0.0000647',
    fees: [{ label: 'Outbound Fee', amount: '0.00000942', ticker: 'BTC' }],
    priceImpact: '0.18%',
    tolerancePercent: '1',
    highImpact: false,
    inboundAddress: 'bc1qleccvault',
    memo: '=:b:bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
    expiresAt: Math.floor(Date.now() / 1000) + 600,
    provider: 'THORCHAIN',
    providerLabel: 'THORChain',
    involvesLtc: true,
    ...overrides
  }
}

test('decimal amounts become 1e8 base units', () => {
  assert.equal(decimalToBase('0.1'), '10000000')
  assert.equal(decimalToBase('1'), '100000000')
  assert.equal(decimalToBase('0'), null)
  assert.equal(decimalToBase('1e8'), null)
  assert.equal(decimalToBase('0.000000001'), null)
})

test('monero, zano, and zcash are not no-js assets', () => {
  assert.equal(toNojsAsset('XMR.XMR'), null)
  assert.equal(toNojsAsset('ZANO.ZANO'), null)
  assert.equal(toNojsAsset('ZEC.ZEC'), null)
  assert.equal(toNojsAsset('zec.zec'), null)
  assert.equal(toNojsAsset('ZEC.ZEC-SHIELDED'), null)
  assert.equal(toNojsAsset('ADA.ADA')?.id, 'ADA.ADA')
  assert.equal(toNojsAsset('btc.btc')?.id, 'btc.btc')
  assert.ok(toNojsAsset('BTC.BTC'))
  assert.equal(toNojsAsset('KUJI.KUJI'), null)
})

test('a no-js quote refuses Zcash on either side', async () => {
  const result = await quoteNojsSwap({
    assets: [sell, buy],
    fromId: 'ZEC.ZEC',
    toId: 'BTC.BTC',
    amount: '1',
    destination: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
    refund: ''
  })
  assert.equal(result.ok, false)
  if (!result.ok) assert.equal(result.error, 'Choose a listed asset on each side.')
})

test('addresses use chain checksums', () => {
  assert.equal(isValidChainAddress(Chain.Bitcoin, 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'), true)
  assert.equal(isValidChainAddress(Chain.Bitcoin, 'not-an-address'), false)
  assert.equal(isValidChainAddress(Chain.Ethereum, '0x742d35cc6634c0532925a3b844bc9e7595f0beb0'), true)
  assert.equal(isValidChainAddress(Chain.Ethereum, '0x1234'), false)
  const thor = toBech32('thor', new Uint8Array(20).fill(2))
  assert.equal(isValidChainAddress(Chain.THORChain, thor), true)
  assert.equal(isValidChainAddress(Chain.THORChain, 'thor1not-a-real-name'), false)
})

test('quote bodies keep the site affiliate split', () => {
  const previous = {
    name: process.env.AFFILIATE_THOR_NAME,
    bps: process.env.AFFILIATE_THOR_BPS,
    mayaName: process.env.AFFILIATE_MAYA_NAME,
    mayaBps: process.env.AFFILIATE_MAYA_BPS
  }
  process.env.AFFILIATE_THOR_NAME = 'thorname'
  process.env.AFFILIATE_THOR_BPS = '5'
  delete process.env.AFFILIATE_MAYA_NAME
  delete process.env.AFFILIATE_MAYA_BPS
  try {
    const bodies = splitQuoteBodies(
      quoteRequestBody({
        sell,
        buy,
        sellAmount: '0.1',
        destination: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'
      }),
      true
    ) as Array<Record<string, unknown>>
    const thor = bodies.find(body => JSON.stringify(body.providers).includes('THOR'))
    const maya = bodies.find(body => JSON.stringify(body.providers).includes('MAYA'))
    assert.equal(thor?.affiliate, 'thorname')
    assert.equal(thor?.affiliateFee, 5)
    assert.equal(thor?.slippage, 1)
    assert.equal('affiliate' in (maya ?? {}), false)

    process.env.AFFILIATE_MAYA_NAME = 'lps'
    process.env.AFFILIATE_MAYA_BPS = '5'
    const withMaya = splitQuoteBodies(
      quoteRequestBody({
        sell,
        buy,
        sellAmount: '0.1',
        destination: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'
      }),
      true
    ) as Array<Record<string, unknown>>
    const mayaWithFee = withMaya.find(body => JSON.stringify(body.providers).includes('MAYA'))
    assert.equal(mayaWithFee?.affiliate, 'lps')
    assert.equal(mayaWithFee?.affiliateFee, 5)
  } finally {
    if (previous.name === undefined) delete process.env.AFFILIATE_THOR_NAME
    else process.env.AFFILIATE_THOR_NAME = previous.name
    if (previous.bps === undefined) delete process.env.AFFILIATE_THOR_BPS
    else process.env.AFFILIATE_THOR_BPS = previous.bps
    if (previous.mayaName === undefined) delete process.env.AFFILIATE_MAYA_NAME
    else process.env.AFFILIATE_MAYA_NAME = previous.mayaName
    if (previous.mayaBps === undefined) delete process.env.AFFILIATE_MAYA_BPS
    else process.env.AFFILIATE_MAYA_BPS = previous.mayaBps
  }
})

test('stage list marks the first unfinished step as current', () => {
  const rows = stagesFromNode({
    inbound_observed: { completed: true },
    inbound_confirmation_counted: { completed: false, remaining_confirmation_seconds: 40 },
    inbound_finalised: { completed: false },
    swap_status: {}
  })
  assert.deepEqual(
    rows.map(row => [row.id, row.state]),
    [
      ['inbound_observed', 'done'],
      ['inbound_confirmation_counted', 'current'],
      ['inbound_finalised', 'waiting']
    ]
  )
  assert.match(rows[1]?.detail ?? '', /40 seconds/)
})

function noScriptTag(html: string) {
  return !html.toLowerCase().includes('<script')
}

function documentHosts(html: string): string[] {
  const hosts: string[] = []
  for (const match of html.matchAll(/https:\/\/[^\s"'<>]+/g)) {
    try {
      hosts.push(new URL(match[0]).hostname)
    } catch {
      // A truncated match is not a host we would request.
    }
  }
  return hosts
}

test('form is server HTML with no script and posts to this site', () => {
  const html = renderForm({
    theme: 'plasma',
    assets: [sell, buy],
    values: { amount: '0.1' }
  })
  assert.match(html, /class="plasma"/)
  assert.match(html, /method="post" action="\/nojs\/quote"/)
  assert.match(html, /Powered by/)
  assert.match(html, /THORChain/)
  assert.match(html, /Mozilla Observatory/)
  assert.match(html, /https:\/\/developer\.mozilla\.org\/en-US\/observatory\/analyze\?host=www\.leprechaunswap\.io/)
  assert.match(html, /rel="noopener noreferrer"/)
  assert.match(html, /target="_blank"/)
  assert.match(html, /security headers scan/)
  assert.equal(html.toLowerCase().includes('audit'), false)
  assert.equal(documentHosts(html).some(host => host === 'observatory-api.mdn.mozilla.net'), false)
  assert.equal(noScriptTag(html), true)
  // The shared stylesheet names .xmr-actions. This checks the page body.
  const body = html.slice(html.indexOf('<body'))
  assert.doesNotMatch(body, /XMR|Monero swap/i)
  assert.match(html, /does not offer Monero/)
  assert.match(html, /property="og:title"/)
  assert.match(html, /No scripts. No cookies/)
  assert.match(html, /rel="canonical"/)
})

test('quote page shows the swap warnings, memo, and inline svg', async () => {
  const address = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'
  const qr = inboundQrSvg(address)
  assert.match(qr, /<svg/)
  assert.match(qr, /<rect /)
  assert.equal(qr.includes(address), false)
  assert.equal(noScriptTag(qr), true)
  const html = renderQuote({ theme: 'forest', quote: sampleQuote(), qr })
  assert.match(html, /class="dark"/)
  assert.ok(html.includes(SEND_EXACT))
  assert.ok(html.includes(LOSS_OF_FUNDS))
  assert.ok(html.includes(MEMO_REQUIRED))
  assert.match(html, /MWEB/)
  assert.match(html, /role="img"/)
  assert.ok(html.includes('bc1qleccvault'))
  assert.equal(noScriptTag(html), true)
  assert.doesNotMatch(html, /http-equiv="refresh"/)
})

test('an expired quote does not show the deposit address', () => {
  const html = renderQuote({
    theme: 'forest',
    quote: sampleQuote({ expiresAt: Math.floor(Date.now() / 1000) - 5, inboundAddress: 'bc1qsecretvault' }),
    qr: '<svg></svg>'
  })
  assert.match(html, new RegExp(EXPIRED_TITLE))
  assert.doesNotMatch(html, /bc1qsecretvault/)
  assert.doesNotMatch(html, /role="img"/)
})

test('the no-js observatory badge uses the cached letter or view scan', async () => {
  resetObservatoryGradeCache()
  try {
    const cold = renderForm({ theme: 'forest', assets: [sell, buy] })
    assert.match(cold, /class="dark"/)
    assert.match(cold, /Mozilla Observatory <span>view scan<\/span>/)
    assert.equal(noScriptTag(cold), true)
    await getObservatoryGrade({
      now: Date.now(),
      fetch: async () =>
        new Response(JSON.stringify({ history: [{ grade: 'B+', scanned_at: '2026-12-06T00:00:00.000Z' }], scan: { grade: 'A+', error: null } }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
    })
    const hot = renderForm({ theme: 'plasma', assets: [sell, buy] })
    assert.match(hot, /class="plasma"/)
    assert.match(hot, /Mozilla Observatory <span>A\+<\/span>/)
    assert.match(hot, /aria-label="Mozilla Observatory security headers scan, grade A\+"/)
    assert.match(hot, /Powered by/)
    assert.equal(noScriptTag(hot), true)
  } finally {
    resetObservatoryGradeCache()
  }
})

test('html text is escaped', () => {
  assert.equal(escapeHtml(`<a href="x">&`), '&lt;a href=&quot;x&quot;&gt;&amp;')
  const html = renderQuote({ theme: 'forest', error: '<script>alert(1)</script>' })
  assert.ok(html.includes('&lt;script&gt;'))
  assert.equal(noScriptTag(html), true)
})

test('a private order that is still waiting says so and does not show a deposit', () => {
  const html = renderStatus({
    theme: 'forest',
    hash: 'ord-sol-xmr',
    refresh: true,
    lookup: {
      kind: 'found',
      swap: {
        status: 'pending',
        detail: 'awaiting',
        sent: { ticker: 'SOL', caption: 'SOL', amount: '1.25' },
        received: { ticker: 'XMR', caption: 'XMR', amount: '0.2', estimated: true },
        via: 'private'
      }
    }
  })
  assert.match(html, /Waiting for deposit/)
  assert.match(html, /Waiting for your deposit\. Nothing has been received\./)
  assert.match(html, /Private order, via kyc\.rip/)
  assert.doesNotMatch(html, /The inbound transaction has been seen/)
  assert.doesNotMatch(html, /Confirming/)
  assert.equal(noScriptTag(html), true)
})

test('status page refreshes with meta refresh and no script', () => {
  const html = renderStatus({
    theme: 'plasma',
    hash: 'AA'.repeat(32),
    refresh: true,
    stages: [{ id: 'inbound_observed', label: 'Seen on the source chain', state: 'done' }],
    lookup: {
      kind: 'found',
      swap: {
        status: 'confirming',
        detail: 'confirming',
        sent: { ticker: 'LTC', caption: 'LTC on Litecoin', amount: '0.1' },
        received: { ticker: 'BTC', caption: 'BTC on Bitcoin', amount: '0.00006', estimated: true }
      }
    }
  })
  assert.match(html, /http-equiv="refresh" content="20"/)
  assert.match(html, /Seen on the source chain/)
  assert.match(html, /Confirming/)
  assert.equal(noScriptTag(html), true)
})
