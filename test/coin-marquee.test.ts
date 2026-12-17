import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  marqueeCoins,
  XMR_LOGO,
  XMR_PRIVATE_LABEL,
  XMR_PRIVATE_STRIP_HREF,
  XMR_PRIVATE_STRIP_NOTE,
  ZANO_LOGO,
  ZANO_PRIVATE_HREF,
  ZANO_PRIVATE_LABEL,
  ZANO_PRIVATE_NOTE
} from '../src/lib/coin-marquee.ts'

const view = readFileSync(new URL('../src/components/home/coin-marquee.tsx', import.meta.url), 'utf8')
const model = readFileSync(new URL('../src/lib/coin-marquee.ts', import.meta.url), 'utf8')

test('XMR leads the strip in both gate states', () => {
  const waiting = marqueeCoins(false)
  const live = marqueeCoins(true)
  assert.equal(waiting[0]?.ticker, 'XMR')
  assert.equal(waiting[0]?.privateSwap, true)
  assert.equal(waiting[0]?.src, XMR_LOGO)
  assert.equal(live[0]?.ticker, 'XMR')
  assert.equal(live[0]?.privateSwap, false)
  assert.equal(live[0]?.src, XMR_LOGO)
  assert.equal(waiting[1]?.ticker, 'ZANO')
  assert.equal(waiting[1]?.privateSwap, true)
  assert.equal(waiting[1]?.src, ZANO_LOGO)
  assert.equal(live[1]?.ticker, 'ZANO')
  assert.equal(live[1]?.privateSwap, true)
  assert.equal(live[2]?.ticker, 'BTC')
  assert.equal(waiting[3]?.ticker, 'ETH')
  assert.ok(waiting.slice(2).every(coin => coin.privateSwap === false))
  assert.deepEqual(
    waiting.map(coin => coin.ticker),
    live.map(coin => coin.ticker)
  )
  assert.equal(waiting.map(coin => coin.ticker).indexOf('XMR') < waiting.map(coin => coin.ticker).indexOf('SOL'), true)
  assert.equal(waiting.some(coin => coin.ticker === 'TON' || coin.href?.toUpperCase().includes('TON')), false)
  assert.equal(live.some(coin => coin.ticker === 'TON' || coin.href?.toUpperCase().includes('TON')), false)
})

test('a closed native gate links XMR to the private tab, and a live gate matches the other coins', () => {
  assert.match(view, /xmrSwapsLive\(\)/)
  assert.doesNotMatch(view, /NEXT_PUBLIC_XMR_ENABLED/)
  assert.doesNotMatch(view, /<button[\s>]/)
  assert.doesNotMatch(view, /coming soon/i)
  assert.doesNotMatch(view, /marquee-soon/)
  assert.match(view, /coin\.href/)
  assert.equal(view.match(/<a[\s>]/g)?.length, 1)
  assert.match(view, /aria-label=\{`\$\{coin\.label\}/)
  assert.match(view, /title=\{coin\.note\}/)
  assert.match(view, /marquee-coin is-private/)
  assert.match(view, /marquee-private/)
  assert.match(view, /coin\.privateSwap/)
  assert.match(view, />Private swaps</)
  assert.equal(XMR_PRIVATE_LABEL, 'XMR · Private swaps')
  assert.equal(XMR_PRIVATE_STRIP_HREF, '/sell-XMR-buy-BTC?private=true')
  assert.match(XMR_PRIVATE_STRIP_NOTE, /kyc\.rip/)
  assert.match(XMR_PRIVATE_STRIP_NOTE, /not a THORChain/)
  assert.match(model, /xmr-private/)
  assert.doesNotMatch(model, /coming soon/i)

  const privateBranch = view.slice(view.indexOf('if (coin.privateSwap)'), view.indexOf('\n  return ('))
  assert.match(privateBranch, /coin\.href/)
  assert.doesNotMatch(privateBranch, /setAsset|getQuotes|href="\/monero"/)

  const waiting = marqueeCoins(false)
  const live = marqueeCoins(true)
  const zano = waiting.find(coin => coin.ticker === 'ZANO')
  assert.equal(zano?.href, ZANO_PRIVATE_HREF)
  assert.equal(zano?.label, ZANO_PRIVATE_LABEL)
  assert.equal(ZANO_PRIVATE_HREF, '/sell-BTC-buy-ZANO?private=true')
  assert.equal(ZANO_PRIVATE_LABEL, 'ZANO · Private swaps')
  assert.match(ZANO_PRIVATE_NOTE, /kyc\.rip/)
  assert.match(ZANO_PRIVATE_NOTE, /not a THORChain/)
  assert.equal(ZANO_PRIVATE_NOTE.toLowerCase().includes('audit'), false)
  const zanoSvg = readFileSync(new URL('../public/networks/zano.svg', import.meta.url), 'utf8')
  assert.match(zanoSvg, /viewBox="0 0 64 64"/)
  assert.match(zanoSvg, /#18CFD7/)
  assert.match(zanoSvg, /#0B1035/)
  assert.equal(/#7E3FFF|#A366FF/.test(zanoSvg), false)
  const marquee = readFileSync(new URL('../src/components/home/coin-marquee.tsx', import.meta.url), 'utf8')
  assert.equal(marquee.includes('object-contain'), true)
  assert.equal(marquee.includes('scale-'), false)
  assert.equal(live.find(coin => coin.ticker === 'ZANO')?.privateSwap, true)
})

test('the no-JavaScript swap pages do not render this carousel', () => {
  const nojs = readFileSync(new URL('../src/lib/nojs/pages.ts', import.meta.url), 'utf8')
  const home = readFileSync(new URL('../src/app/components/swap-page.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(nojs, /marquee|CoinMarquee|monero-symbol/)
  assert.match(home, /CoinMarquee/)
})
