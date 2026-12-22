import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { Chain } from '@tcswap/core'
import type { NojsAsset } from '../src/lib/nojs/assets.ts'
import { renderForm } from '../src/lib/nojs/pages.ts'

const leaf = readFileSync(new URL('../src/components/cannabis-leaf.tsx', import.meta.url), 'utf8')
const footer = readFileSync(new URL('../src/components/footer/footer.tsx', import.meta.url), 'utf8')
const theme = readFileSync(new URL('../src/components/header/theme-switch-button.tsx', import.meta.url), 'utf8')
const falling = readFileSync(new URL('../src/components/falling-leaves.tsx', import.meta.url), 'utf8')
const nojs = readFileSync(new URL('../src/lib/nojs/html.ts', import.meta.url), 'utf8')
const png = readFileSync(new URL('../public/cannabis-leaf.png', import.meta.url))

test('every cannabis leaf surface uses the logo coin leaf PNG', () => {
  assert.match(leaf, /src="\/cannabis-leaf\.png"/)
  assert.match(leaf, /aria-hidden="true"/)
  assert.match(footer, /CannabisLeaf/)
  assert.match(theme, /CannabisLeaf/)
  assert.match(falling, /CannabisLeaf/)
  assert.match(nojs, /src="\/cannabis-leaf\.png"/)
  assert.equal(png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), true)
})

test('the no-JS footer draws the logo coin leaf PNG', () => {
  const sell: NojsAsset = { id: 'LTC.LTC', chain: Chain.Litecoin, ticker: 'LTC', chainLabel: 'Litecoin' }
  const buy: NojsAsset = { id: 'BTC.BTC', chain: Chain.Bitcoin, ticker: 'BTC', chainLabel: 'Bitcoin' }
  const html = renderForm({ theme: 'forest', assets: [sell, buy] })
  assert.match(html, /Created on/)
  assert.match(html, /<img src="\/cannabis-leaf\.png" alt="" aria-hidden="true" width="20" height="20">/)
})
