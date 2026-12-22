import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { Chain } from '@tcswap/core'
import { CANNABIS_LEAF_PATH, cannabisLeafSvgMarkup } from '../src/lib/cannabis-leaf.ts'
import type { NojsAsset } from '../src/lib/nojs/assets.ts'
import { renderForm } from '../src/lib/nojs/pages.ts'

const leaf = readFileSync(new URL('../src/components/cannabis-leaf.tsx', import.meta.url), 'utf8')
const footer = readFileSync(new URL('../src/components/footer/footer.tsx', import.meta.url), 'utf8')
const theme = readFileSync(new URL('../src/components/header/theme-switch-button.tsx', import.meta.url), 'utf8')
const falling = readFileSync(new URL('../src/components/falling-leaves.tsx', import.meta.url), 'utf8')
const nojs = readFileSync(new URL('../src/lib/nojs/html.ts', import.meta.url), 'utf8')
const oldLeaflet = 'M0 0 C-1.1 -3.4 -2.6 -6.2 -2.2 -9.4'

test('every cannabis leaf surface uses the shared 7-leaflet path', () => {
  assert.match(leaf, /CANNABIS_LEAF_PATH/)
  assert.match(footer, /CannabisLeaf/)
  assert.match(theme, /CannabisLeaf/)
  assert.match(falling, /CannabisLeaf/)
  assert.match(nojs, /cannabisLeafSvgMarkup/)
  assert.equal(leaf.includes(oldLeaflet), false)
  assert.equal(nojs.includes(oldLeaflet), false)
  assert.equal(CANNABIS_LEAF_PATH.includes('M31.22 41.95'), true)
  assert.equal((CANNABIS_LEAF_PATH.match(/ Z/g) ?? []).length, 8)
})

test('the no-JS footer draws the shared cannabis leaf', () => {
  const sell: NojsAsset = { id: 'LTC.LTC', chain: Chain.Litecoin, ticker: 'LTC', chainLabel: 'Litecoin' }
  const buy: NojsAsset = { id: 'BTC.BTC', chain: Chain.Bitcoin, ticker: 'BTC', chainLabel: 'Bitcoin' }
  const html = renderForm({ theme: 'forest', assets: [sell, buy] })
  assert.match(html, /Created on/)
  assert.equal(html.includes(CANNABIS_LEAF_PATH), true)
  assert.equal(html.includes(cannabisLeafSvgMarkup()), true)
  assert.equal(html.includes(oldLeaflet), false)
})
