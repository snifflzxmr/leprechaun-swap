import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { marqueeCoins, XMR_LOGO, XMR_SOON_LABEL, XMR_SOON_NOTE } from '../src/lib/coin-marquee.ts'

const view = readFileSync(new URL('../src/components/home/coin-marquee.tsx', import.meta.url), 'utf8')
const model = readFileSync(new URL('../src/lib/coin-marquee.ts', import.meta.url), 'utf8')

test('XMR leads the strip in both gate states', () => {
  const waiting = marqueeCoins(false)
  const live = marqueeCoins(true)
  assert.equal(waiting[0]?.ticker, 'XMR')
  assert.equal(waiting[0]?.soon, true)
  assert.equal(waiting[0]?.src, XMR_LOGO)
  assert.equal(live[0]?.ticker, 'XMR')
  assert.equal(live[0]?.soon, false)
  assert.equal(live[0]?.src, XMR_LOGO)
  assert.equal(live[1]?.ticker, 'BTC')
  assert.equal(waiting[2]?.ticker, 'ETH')
  assert.ok(waiting.slice(1).every(coin => coin.soon === false))
  assert.deepEqual(
    waiting.map(coin => coin.ticker),
    live.map(coin => coin.ticker)
  )
  assert.equal(waiting.map(coin => coin.ticker).indexOf('XMR') < waiting.map(coin => coin.ticker).indexOf('SOL'), true)
})

test('a closed gate cannot select XMR, and a live gate matches the other coins', () => {
  assert.match(view, /xmrSwapsLive\(\)/)
  assert.doesNotMatch(view, /NEXT_PUBLIC_XMR_ENABLED/)
  assert.doesNotMatch(view, /<button[\s>]/)
  assert.match(view, /href="\/monero"/)
  assert.equal(view.match(/<a[\s>]/g)?.length, 1)
  assert.match(view, /aria-label=\{`\$\{XMR_SOON_LABEL\}/)
  assert.match(view, /title=\{XMR_SOON_NOTE\}/)
  assert.match(view, /marquee-coin is-soon/)
  assert.match(view, /marquee-soon/)
  assert.match(view, /coin\.soon/)
  assert.match(view, />Soon</)
  assert.equal(XMR_SOON_LABEL, 'XMR, coming soon')
  assert.equal(XMR_SOON_NOTE, 'XMR swaps arrive when THORChain opens its Monero pool')
  assert.match(model, /XMR swaps arrive when THORChain opens its Monero pool/)

  const soonBranch = view.slice(view.indexOf('if (coin.soon)'), view.indexOf('\n  return ('))
  assert.match(soonBranch, /href="\/monero"/)
  assert.doesNotMatch(soonBranch, /setAsset|getQuotes|sell-/)
})

test('the no-JavaScript swap pages do not render this carousel', () => {
  const nojs = readFileSync(new URL('../src/lib/nojs/pages.ts', import.meta.url), 'utf8')
  const home = readFileSync(new URL('../src/app/components/swap-page.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(nojs, /marquee|CoinMarquee|monero-symbol/)
  assert.match(home, /CoinMarquee/)
})
