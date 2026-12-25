import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { listingShareOrigin, listingSharePath, listingSharePayload, listingShareUrl } from '../src/lib/bazaar/share.ts'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('bazaar listing share urls stay on the listing path with no tracking params', () => {
  assert.equal(listingSharePath('lst_abc123'), '/bazaar/listing/lst_abc123')
  assert.equal(listingSharePath('not-a-listing'), null)
  assert.equal(listingShareUrl('lst_abc123', 'https://www.leprechaunswap.io'), 'https://www.leprechaunswap.io/bazaar/listing/lst_abc123')
  assert.equal(listingShareUrl('lst_abc123', 'http://127.0.0.1:3000/bazaar?utm_source=x'), 'http://127.0.0.1:3000/bazaar/listing/lst_abc123')
  assert.equal(listingShareOrigin('https://evil.example/path?utm_campaign=1'), 'https://evil.example')
  assert.equal(listingShareUrl('lst_abc123')?.includes('utm_'), false)
  const payload = listingSharePayload({
    id: 'lst_abc123',
    title: '  Oak desk  ',
    priceXmr: '0.42',
    origin: 'https://www.leprechaunswap.io'
  })
  assert.deepEqual(payload, {
    title: 'Oak desk',
    text: 'Oak desk · 0.42 XMR',
    url: 'https://www.leprechaunswap.io/bazaar/listing/lst_abc123'
  })
  assert.equal(listingSharePayload({ id: 'bad', title: 'Nope' }), null)
})

test('bazaar listing pages keep direct share metadata and a working Share control', () => {
  const page = read('src/app/bazaar/listing/[id]/page.tsx')
  assert.match(page, /listingShareMetadata/)
  assert.match(page, /BazaarListing/)
  const metadata = read('src/lib/bazaar/metadata.ts')
  assert.match(metadata, /path: `\/bazaar\/listing\/\$\{listing\.id\}`/)
  const share = read('src/components/bazaar/share-listing.tsx')
  assert.match(share, /navigator\.share/)
  assert.match(share, /AbortError/)
  assert.match(share, /navigator\.clipboard\?\.writeText/)
  assert.match(share, /document\.execCommand\('copy'\)/)
  assert.match(share, /Copied link/)
  assert.match(share, /stopPropagation/)
  assert.equal(share.includes('utm_'), false)
  assert.equal(/https?:\/\/(www\.)?(twitter|x|facebook|t\.me|telegram)/i.test(share), false)
  const listing = read('src/components/bazaar/listing.tsx')
  const browse = read('src/components/bazaar/browse.tsx')
  const seller = read('src/components/bazaar/seller.tsx')
  assert.match(listing, /ShareListingButton/)
  assert.match(browse, /ShareListingButton compact/)
  assert.match(seller, /ShareListingButton compact/)
  assert.match(browse, /href=\{`\/bazaar\/listing\/\$\{listing\.id\}`\}/)
})
