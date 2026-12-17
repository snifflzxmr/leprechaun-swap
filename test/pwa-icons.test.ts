import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PNG } from 'pngjs'

// The installed splash draws the manifest icon inside a circle. These icons
// are the full poster (mascot plus the LEPRECHAUN SWAP wordmark). Maskable
// artwork is scaled so every opaque pixel stays inside a centered circle of
// about 84.5% of the canvas — inside the 88% circle and inside the outer
// splash circle. `any` icons fill about 95% of the canvas height.

const BRAND = [6, 17, 13] // #06110d, manifest background_color
const ANY_SIZES = [72, 96, 128, 144, 152, 180, 192, 384, 512]

function readPng(path: string) {
  return PNG.sync.read(readFileSync(new URL(path, import.meta.url)))
}

function isArtwork(data: Buffer, i: number) {
  const r = data[i]
  const g = data[i + 1]
  const b = data[i + 2]
  const a = data[i + 3]
  if (a < 16) return false
  if (a > 240 && Math.abs(r - BRAND[0]) + Math.abs(g - BRAND[1]) + Math.abs(b - BRAND[2]) < 18) return false
  return true
}

function artwork(png: PNG) {
  const { width, height, data } = png
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  let maxD = 0
  const cx = width / 2
  const cy = height / 2
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (!isArtwork(data, i)) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
      if (d > maxD) maxD = d
    }
  }
  assert.ok(maxX >= 0, 'icon has no artwork')
  return {
    widthRatio: (maxX - minX + 1) / width,
    heightRatio: (maxY - minY + 1) / height,
    diameterRatio: (2 * maxD) / width,
    marginLeft: minX,
    marginRight: width - 1 - maxX,
    marginTop: minY,
    marginBottom: height - 1 - maxY
  }
}

function outsideCircle(png: PNG, diameter: number) {
  const { width, height, data } = png
  const radius = (diameter / 2) * width
  const cx = width / 2
  const cy = height / 2
  let count = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (!isArtwork(data, i)) continue
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > radius) count++
    }
  }
  return count
}

function corner(png: PNG) {
  return [png.data[0], png.data[1], png.data[2], png.data[3]]
}

function assertFullPoster(box: ReturnType<typeof artwork>, label: string) {
  const aspect = box.widthRatio / box.heightRatio
  assert.ok(aspect > 0.68 && aspect < 0.76, `${label} poster aspect ${aspect}`)
  assert.ok(Math.abs(box.marginLeft - box.marginRight) <= 2, `${label} horizontal center`)
  assert.ok(Math.abs(box.marginTop - box.marginBottom) <= 2, `${label} vertical center`)
}

test('purpose any icons are the full logo filling most of the height', () => {
  for (const size of ANY_SIZES) {
    const png = readPng(`../public/icons/pwa/icon-${size}.png`)
    assert.equal(png.width, size)
    assert.equal(png.height, size)
    const box = artwork(png)
    assert.ok(box.heightRatio >= 0.94 && box.heightRatio <= 0.96, `${size} height fill ${box.heightRatio}`)
    assert.ok(box.widthRatio >= 0.66 && box.widthRatio <= 0.7, `${size} width fill ${box.widthRatio}`)
    assertFullPoster(box, `any ${size}`)
    assert.equal(corner(png)[3], 0)
  }
})

test('maskable icons keep the full logo inside the splash circle on the brand background', () => {
  for (const size of [192, 512]) {
    const png = readPng(`../public/icons/pwa/maskable-${size}.png`)
    assert.equal(png.width, size)
    assert.equal(png.height, size)
    assert.deepEqual(corner(png), [...BRAND, 255])
    const box = artwork(png)
    assert.ok(box.heightRatio >= 0.8 && box.heightRatio <= 0.85, `${size} height fill ${box.heightRatio}`)
    assert.ok(box.widthRatio >= 0.55 && box.widthRatio <= 0.62, `${size} width fill ${box.widthRatio}`)
    assert.ok(box.diameterRatio >= 0.83 && box.diameterRatio <= 0.88, `${size} circle ${box.diameterRatio}`)
    assertFullPoster(box, `maskable ${size}`)
    assert.equal(outsideCircle(png, 0.88), 0, `${size} pixels outside the 88% circle`)
    assert.equal(outsideCircle(png, 1), 0, `${size} pixels outside the outer circle`)
  }
})

test('browser and apple icons use the same full logo', () => {
  const icon512 = readPng('../public/icon.png')
  const icon192 = readPng('../public/icon-192.png')
  const apple = readPng('../public/apple-touch-icon.png')
  assert.equal(icon512.width, 512)
  assert.equal(icon512.height, 512)
  assert.equal(icon192.width, 192)
  assert.equal(icon192.height, 192)
  assert.equal(apple.width, 180)
  assert.equal(apple.height, 180)
  for (const [label, png] of [
    ['icon.png', icon512],
    ['icon-192.png', icon192],
    ['apple', apple]
  ] as const) {
    const box = artwork(png)
    assert.ok(box.heightRatio >= 0.94 && box.heightRatio <= 0.96, `${label} height ${box.heightRatio}`)
    assertFullPoster(box, label)
  }
  assert.equal(corner(icon512)[3], 0)
  assert.equal(corner(icon192)[3], 0)
  assert.deepEqual(corner(apple), [...BRAND, 255])
})

test('the manifest marks any and maskable separately', () => {
  const source = readFileSync(new URL('../src/app/manifest.ts', import.meta.url), 'utf8')
  assert.match(source, /purpose: 'any'/)
  assert.match(source, /purpose: 'maskable'/)
  assert.doesNotMatch(source, /any maskable/)
  assert.match(source, /background_color: '#06110d'/)
})
