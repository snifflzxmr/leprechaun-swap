import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { corpForPath, isShareCardPath } from '../src/lib/security-headers.ts'

function pngSize(bytes: Buffer): { width: number; height: number } {
  assert.equal(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), true)
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

test('Bazaar and Leprechaun Swap share cards are 1200x630 PNGs', () => {
  const bazaar = readFileSync(new URL('../public/bazaar-og-image.png', import.meta.url))
  const swap = readFileSync(new URL('../public/og-image.png', import.meta.url))
  assert.deepEqual(pngSize(bazaar), { width: 1200, height: 630 })
  assert.deepEqual(pngSize(swap), { width: 1200, height: 630 })
})

test('Bazaar metadata points at the Bazaar share card, and Swap metadata keeps the cannabis-leaf card', () => {
  const bazaar = readFileSync(new URL('../src/lib/bazaar/metadata.ts', import.meta.url), 'utf8')
  const layout = readFileSync(new URL('../src/app/layout.tsx', import.meta.url), 'utf8')
  const page = readFileSync(new URL('../src/lib/page-metadata.ts', import.meta.url), 'utf8')
  const signals = readFileSync(new URL('../src/lib/signals/card-image.tsx', import.meta.url), 'utf8')
  const monero = readFileSync(new URL('../src/lib/monero-card.tsx', import.meta.url), 'utf8')
  const timeMachine = readFileSync(new URL('../src/app/time-machine/card/route.tsx', import.meta.url), 'utf8')
  assert.match(bazaar, /\/bazaar-og-image\.png/)
  assert.match(bazaar, /BAZAAR_OG_IMAGE_WIDTH = 1200/)
  assert.match(bazaar, /BAZAAR_OG_IMAGE_HEIGHT = 630/)
  assert.equal(bazaar.includes('/bazaar-logo.png'), false)
  assert.match(layout, /\/og-image\.png/)
  assert.match(layout, /width: 1200/)
  assert.match(layout, /height: 630/)
  assert.match(page, /width: 1200/)
  assert.match(page, /height: 630/)
  assert.equal(page.includes('2400'), false)
  assert.match(signals, /public\/logo\.png/)
  assert.match(monero, /public\/logo\.png/)
  assert.match(timeMachine, /public\/logo-mark\.png/)
})

test('share-card images are readable cross-origin and allowed for Twitterbot', () => {
  assert.equal(isShareCardPath('/og-image.png'), true)
  assert.equal(isShareCardPath('/bazaar-og-image.png'), true)
  assert.equal(corpForPath('/og-image.png', false), 'cross-origin')
  assert.equal(corpForPath('/bazaar-og-image.png', false), 'cross-origin')
  assert.equal(corpForPath('/bazaar', false), 'same-origin')
  const robots = readFileSync(new URL('../src/app/robots.ts', import.meta.url), 'utf8')
  assert.match(robots, /\/bazaar/)
  assert.match(robots, /\/bazaar-og-image\.png/)
  assert.match(robots, /\/og-image\.png/)
})
