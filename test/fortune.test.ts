import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { FORTUNE_CARD_THEMES, fortuneIndex, fortuneSeed, fortuneTheme, nextFortuneTheme } from '../src/lib/fortune.ts'
import { fortuneFileName, fortuneShareText, isShareAbort } from '../src/lib/fortune-export.ts'

test('fortune index stays inside the line list and ignores addresses', () => {
  const seed = fortuneSeed({
    amountFrom: '0.1',
    tickerFrom: 'BTC',
    chainFrom: 'Bitcoin',
    amountTo: '1.4',
    tickerTo: 'ETH',
    chainTo: 'Ethereum'
  })
  assert.equal(seed.includes('bc1'), false)
  const index = fortuneIndex(seed, 4)
  assert.ok(index >= 0 && index < 4)
  assert.equal(fortuneIndex(seed, 4), index)
  assert.equal(fortuneIndex('x', 1), 0)
})

test('fortune cards cycle cannabis, Tor, and Monero', () => {
  assert.deepEqual([...FORTUNE_CARD_THEMES], ['cannabis', 'tor', 'monero'])
  assert.equal(fortuneTheme('cannabis'), 'cannabis')
  assert.equal(fortuneTheme('tor'), 'tor')
  assert.equal(fortuneTheme('monero'), 'monero')
  assert.equal(fortuneTheme('dark'), 'cannabis')
  assert.equal(fortuneTheme('plasma'), 'cannabis')
  assert.equal(fortuneTheme('psilocybin'), 'cannabis')
  assert.equal(fortuneTheme(undefined), 'cannabis')
  assert.equal(nextFortuneTheme('cannabis'), 'tor')
  assert.equal(nextFortuneTheme('tor'), 'monero')
  assert.equal(nextFortuneTheme('monero'), 'cannabis')
})

test('share text and filenames stay free of addresses', () => {
  const text = fortuneShareText({
    line: 'Three hops. Zero introductions.',
    amountFrom: '0.1',
    tickerFrom: 'BTC',
    amountTo: '1.4',
    tickerTo: 'XMR'
  })
  assert.match(text, /leprechaunswap\.io/)
  assert.equal(text.includes('bc1'), false)
  assert.equal(fortuneFileName('tor'), 'leprechaun-fortune-tor.png')
  assert.equal(isShareAbort({ name: 'AbortError' }), true)
  assert.equal(isShareAbort(new Error('nope')), false)
})

test('fortune dialog restores pointer events above modal overlays', () => {
  const source = readFileSync(new URL('../src/components/fortune-card.tsx', import.meta.url), 'utf8')
  const exporter = readFileSync(new URL('../src/lib/fortune-export.ts', import.meta.url), 'utf8')
  assert.match(source, /pointer-events-auto/)
  assert.match(source, /canShareFiles/)
  assert.match(source, /isShareAbort/)
  assert.match(source, /downloadPng/)
  assert.match(exporter, /navigator\.canShare/)
  assert.match(exporter, /AbortError/)
  const headers = readFileSync(new URL('../src/lib/security-headers.ts', import.meta.url), 'utf8')
  assert.match(headers, /img-src 'self' data: blob: https:/)
})

test('fortune cards draw the site mascot and a gold cannabis leaf field', () => {
  const card = readFileSync(new URL('../src/components/fortune-card.tsx', import.meta.url), 'utf8')
  const paint = readFileSync(new URL('../src/lib/fortune.ts', import.meta.url), 'utf8')
  const art = readFileSync(new URL('../src/lib/fortune-art.ts', import.meta.url), 'utf8')
  const logo = readFileSync(new URL('../src/lib/site-logo.ts', import.meta.url), 'utf8')
  assert.match(card, /loadMascot/)
  assert.match(card, /logo/)
  assert.equal(card.includes('https://'), false)
  assert.match(paint, /drawGoldLeafField/)
  assert.match(paint, /input\.logo/)
  assert.match(art, /drawGoldCannabisLeaf/)
  assert.match(art, /GOLD_LEAF/)
  assert.match(art, /serratedLanceLeaflet/)
  assert.match(art, /lanceolateHalfWidth/)
  assert.match(art, /angle: -0\.68/)
  assert.match(art, /angle: -1\.33/)
  assert.match(art, /angle: -2\.01/)
  assert.match(art, /roundRectPath/)
  assert.match(art, /ctx\.clip\(\)/)
  assert.equal(art.includes('serratedLeaflet'), false)
  assert.match(logo, /AppConfig\.logo/)
  assert.match(logo, /mascotSource/)
})
