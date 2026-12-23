import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('the menu tile uses a filled Bazaar mark that matches the Node tile', () => {
  const menu = read('src/components/global-menu/global-menu.tsx')
  assert.match(menu, /imageSrc: '\/bazaar-tile\.webp', imageFallback: '\/bazaar-tile\.png', href: '\/bazaar'/)
  assert.equal(menu.includes("imageSrc: '/bazaar-logo.png'"), false)
  const tile = readFileSync(new URL('../public/bazaar-tile.png', import.meta.url))
  assert.equal(tile.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), true)
  const webp = readFileSync(new URL('../public/bazaar-tile.webp', import.meta.url))
  assert.equal(webp.subarray(0, 4).toString('ascii'), 'RIFF')
  assert.equal(webp.subarray(8, 12).toString('ascii'), 'WEBP')
})

test('pages without the main header link to the Market', () => {
  const pages = [
    'src/app/about/page.tsx',
    'src/app/contact/page.tsx',
    'src/app/developers/page.tsx',
    'src/app/developers/[topic]/page.tsx',
    'src/app/privacy/page.tsx',
    'src/app/terms/page.tsx',
    'src/app/privacy-proof/page.tsx'
  ]
  for (const path of pages) {
    const source = read(path)
    assert.match(source, /PlainSiteHeader/, `${path} should use the plain site header`)
  }
  const header = read('src/components/plain-site-header.tsx')
  assert.match(header, /href="\/bazaar"/)
  assert.match(header, />\s*Market\s*</)
  const widget = read('src/app/widget/page.tsx')
  assert.equal(widget.includes('Market'), false)
  assert.equal(widget.includes('/bazaar'), false)
  assert.equal(widget.includes('PlainSiteHeader'), false)
})

test('the no-JavaScript pages link to the Market', () => {
  const html = read('src/lib/nojs/html.ts')
  assert.match(html, /<a href="\/bazaar">Market<\/a>/)
  assert.match(html, /themeLinks/)
})
