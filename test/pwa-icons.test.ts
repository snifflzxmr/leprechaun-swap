import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PNG } from 'pngjs'

// Android's splash screen places the manifest icon inside a circle. Artwork
// that already sits in a wide margin gets shrunk a second time, which is what
// made the installed-app logo tiny. These bounds lock the fill that fixed it.

const BRAND = [6, 17, 13] // #06110d, manifest background_color

function readPng(path: string) {
  return PNG.sync.read(readFileSync(new URL(path, import.meta.url)))
}

function fill(png: PNG) {
  const { width, height, data } = png
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const a = data[i + 3]
      if (a < 16) continue
      if (a > 240 && Math.abs(r - BRAND[0]) + Math.abs(g - BRAND[1]) + Math.abs(b - BRAND[2]) < 18) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }
  assert.ok(maxX >= 0, 'icon has no artwork')
  return {
    widthRatio: (maxX - minX + 1) / width,
    heightRatio: (maxY - minY + 1) / height,
    marginLeft: minX,
    marginRight: width - 1 - maxX,
    marginTop: minY,
    marginBottom: height - 1 - maxY
  }
}

function corner(png: PNG) {
  return [png.data[0], png.data[1], png.data[2], png.data[3]]
}

test('purpose any icons fill the square', () => {
  for (const size of [192, 512]) {
    const png = readPng(`../public/icons/pwa/icon-${size}.png`)
    assert.equal(png.width, size)
    assert.equal(png.height, size)
    const box = fill(png)
    assert.ok(box.widthRatio >= 0.9, `${size} width fill ${box.widthRatio}`)
    assert.ok(box.heightRatio >= 0.9, `${size} height fill ${box.heightRatio}`)
    assert.ok(Math.abs(box.marginLeft - box.marginRight) <= 2)
    assert.equal(corner(png)[3], 0)
  }
})

test('maskable icons keep the mascot in the 80% safe zone on the brand background', () => {
  for (const size of [192, 512]) {
    const png = readPng(`../public/icons/pwa/maskable-${size}.png`)
    assert.equal(png.width, size)
    assert.equal(png.height, size)
    assert.deepEqual(corner(png), [...BRAND, 255])
    const box = fill(png)
    assert.ok(box.widthRatio >= 0.75 && box.widthRatio <= 0.85, `${size} width fill ${box.widthRatio}`)
    assert.ok(box.heightRatio >= 0.75 && box.heightRatio <= 0.85, `${size} height fill ${box.heightRatio}`)
    // 10% padding on each side is the safe zone. A couple of pixels of rounding is fine.
    const pad = size * 0.1
    for (const margin of [box.marginLeft, box.marginRight, box.marginTop, box.marginBottom]) {
      assert.ok(Math.abs(margin - pad) <= size * 0.02, `margin ${margin} vs ${pad}`)
    }
  }
})

test('browser and apple icons use the same full-bleed mascot', () => {
  const icon512 = readPng('../public/icon.png')
  const icon192 = readPng('../public/icon-192.png')
  const apple = readPng('../public/apple-touch-icon.png')
  assert.equal(icon512.width, 512)
  assert.equal(icon192.width, 192)
  assert.equal(apple.width, 180)
  assert.equal(apple.height, 180)
  assert.ok(fill(icon512).widthRatio >= 0.9)
  assert.ok(fill(icon192).widthRatio >= 0.9)
  assert.deepEqual(corner(apple), [...BRAND, 255])
  assert.ok(fill(apple).widthRatio >= 0.9)
})

test('the manifest marks any and maskable separately', () => {
  const source = readFileSync(new URL('../src/app/manifest.ts', import.meta.url), 'utf8')
  assert.match(source, /purpose: 'any'/)
  assert.match(source, /purpose: 'maskable'/)
  assert.doesNotMatch(source, /any maskable/)
  assert.match(source, /background_color: '#06110d'/)
})
