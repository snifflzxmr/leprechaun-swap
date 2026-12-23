import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('bazaar product photos use contain frames instead of cropped covers', () => {
  const files = [
    'src/components/bazaar/listing-thumb.tsx',
    'src/components/bazaar/listing-gallery.tsx',
    'src/components/bazaar/listing-photos.tsx'
  ]
  for (const path of files) {
    const source = read(path)
    assert.match(source, /object-contain/, `${path} should show the full product photo`)
    assert.equal(source.includes('object-cover'), false, `${path} should not crop listing photos`)
  }
  const thumb = read('src/components/bazaar/listing-thumb.tsx')
  assert.match(thumb, /aspect-\[4\/3\]/)
  assert.match(thumb, /max-h-\[520px\]/)
  assert.match(thumb, /bg-\[var\(--lp-night\)\]/)
  const gallery = read('src/components/bazaar/listing-gallery.tsx')
  assert.match(gallery, /View full-size photo/)
  assert.match(gallery, /DialogPrimitive/)
  assert.match(gallery, /aria-label="Close photo"/)
})

test('watchlist, offers, orders, and seller listings render uncropped listing photos', () => {
  const account = read('src/components/bazaar/account.tsx')
  const order = read('src/components/bazaar/order.tsx')
  const sell = read('src/components/bazaar/sell.tsx')
  const browse = read('src/components/bazaar/browse.tsx')
  const seller = read('src/components/bazaar/seller.tsx')
  assert.match(account, /ListingThumb compact/)
  assert.match(account, /listingCoverSrc/)
  assert.match(order, /ListingThumb/)
  assert.match(sell, /ListingThumb compact/)
  assert.match(browse, /ListingThumb/)
  assert.match(seller, /ListingThumb/)
})
