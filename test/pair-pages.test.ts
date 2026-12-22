import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  PAIR_PAGES,
  isDeniedPairSlug,
  pairBySlug,
  pairFromPathname,
  pairMode,
  pairPath,
  swapHref
} from '../src/lib/pair-pages.ts'
import { clientMessagesForPath } from '../src/i18n/client-messages.ts'
import { PAIR_ROUTES } from '../src/lib/pair-slugs.ts'

const REQUIRED = [
  'btc-to-xmr',
  'eth-to-xmr',
  'sol-to-xmr',
  'ltc-to-xmr',
  'usdt-to-xmr',
  'usdc-to-xmr',
  'xmr-to-btc',
  'xmr-to-eth',
  'xmr-to-sol',
  'xmr-to-ltc',
  'btc-to-ltc',
  'ltc-to-btc',
  'eth-to-btc',
  'btc-to-eth'
] as const

test('the compact pair index matches the landing pages', () => {
  assert.deepEqual(
    PAIR_ROUTES.map(route => route.slug),
    PAIR_PAGES.map(page => page.slug)
  )
  for (const page of PAIR_PAGES) {
    const route = PAIR_ROUTES.find(item => item.slug === page.slug)
    assert.ok(route, page.slug)
    assert.equal(route.sell, page.sell.slug)
    assert.equal(route.buy, page.buy.slug)
    assert.equal(route.private, pairMode(page) === 'private')
  }
})

test('required pair landings exist, and XMR pairs open the Private tab', () => {
  for (const slug of REQUIRED) {
    const page = pairBySlug(slug)
    assert.ok(page, slug)
    assert.equal(pairPath(page), `/swap/${slug}`)
    const wantsPrivate = slug.includes('xmr')
    assert.equal(pairMode(page), wantsPrivate ? 'private' : 'standard', slug)
    assert.equal(swapHref(page).includes('private=true'), wantsPrivate, slug)
  }
})

test('unknown and ZEC pair slugs are rejected', () => {
  for (const slug of ['zec-to-xmr', 'btc-to-zec', 'zec-to-btc', 'xmr-to-zec', 'ZEC-to-BTC', 'btc-to-zcash', 'not-a-pair', 'btc-to-unknown']) {
    assert.equal(pairBySlug(slug), undefined, slug)
    assert.equal(pairFromPathname(`/swap/${slug}`), undefined, slug)
  }
  assert.equal(isDeniedPairSlug('zec-to-xmr'), true)
  assert.equal(isDeniedPairSlug('btc-to-eth'), false)
  assert.equal(pairFromPathname('/swap/btc-to-xmr')?.buy.slug, 'XMR')
  assert.equal(pairFromPathname('/swap/btc-to-eth')?.mode, undefined)
})

test('pair pages stay free of denied tickers, audit wording, and live rates', () => {
  for (const page of PAIR_PAGES) {
    const text = `${page.title} ${page.description} ${page.intro.join(' ')} ${page.blurb}`
    assert.equal(text.toLowerCase().includes('audit'), false, page.slug)
    assert.equal(text.includes('$'), false, page.slug)
    if (pairMode(page) === 'private') {
      assert.match(text, /Private tab/)
      assert.match(text, /no-KYC/)
    }
  }
})

test('pair landing routes ship the swap dictionaries and do not statically import wallets', () => {
  const messages = {
    menu: {},
    header: {},
    onion: {},
    announcement: {},
    footer: {},
    wallet: {},
    home: {},
    common: {},
    tx: {},
    tor: {},
    install: {},
    xmr: {},
    fortune: {},
    receipt: {},
    swap: {},
    privacy: { title: 'Routes' },
    compare: { title: 'Compare' }
  }
  const picked = clientMessagesForPath('/swap/btc-to-xmr', messages)
  assert.equal('privacy' in picked, true)
  assert.equal('compare' in picked, true)
  const page = readFileSync(new URL('../src/app/swap/[pair]/page.tsx', import.meta.url), 'utf8')
  assert.match(page, /<Swap \/>/)
  assert.equal(page.includes('@tcswap/wallets'), false)
  assert.equal(page.includes('generateMetadata'), true)
  assert.equal(/fetch\(/.test(page), false)
})
