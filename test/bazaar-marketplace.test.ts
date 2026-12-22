import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, unlinkSync } from 'node:fs'
import { parseListingImage, parseListingImages } from '../src/lib/bazaar/image.ts'
import { usdEstimate } from '../src/lib/bazaar/money.ts'
import { categorySlug, normalizeCategoryName } from '../src/lib/bazaar/categories.ts'

const dbPath = `/tmp/bazaar-marketplace-${process.pid}.sqlite`

function resetDbFiles() {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      unlinkSync(`${dbPath}${suffix}`)
    } catch {
      // Fresh file for this process.
    }
  }
}

const PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

test('listing photos accept png jpeg webp and reject svg oversized and remote urls', () => {
  assert.equal(parseListingImage(PNG_1X1)?.startsWith('data:image/png;base64,'), true)
  assert.equal(parseListingImage(''), null)
  assert.throws(() => parseListingImage('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+'), /PNG, JPEG, or WebP/)
  assert.throws(() => parseListingImage('https://evil.example/photo.png'), /PNG, JPEG, or WebP/)
  assert.throws(() => parseListingImage('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), /PNG, JPEG, or WebP/)
  const huge = `data:image/png;base64,${'A'.repeat(420_100)}`
  assert.throws(() => parseListingImage(huge), /too large|PNG, JPEG, or WebP/)
  const mismatched = PNG_1X1.replace('image/png', 'image/jpeg')
  assert.throws(() => parseListingImage(mismatched), /PNG, JPEG, or WebP/)
})

test('listing photo arrays accept up to 5 images and reject a sixth or an SVG', () => {
  const five = parseListingImages({ images: [PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1] })
  assert.equal(five.length, 5)
  assert.equal(five[0]?.startsWith('data:image/png;base64,'), true)
  assert.deepEqual(parseListingImages({ image: PNG_1X1 }), [parseListingImage(PNG_1X1)])
  assert.throws(() => parseListingImages({ images: [PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1] }), /at most 5 photos/)
  assert.throws(() => parseListingImages({ images: [PNG_1X1, 'data:image/svg+xml;base64,PHN2Zy8+'] }), /PNG, JPEG, or WebP/)
})

test('bazaar usd estimates use a live rate and never the stale 168.40 constant', () => {
  assert.equal(usdEstimate('0.42', 373.12), '$156.71')
  assert.equal(usdEstimate('0.42', null), null)
  assert.equal(usdEstimate('0.42', undefined), null)
  const files = [
    '../src/lib/bazaar/money.ts',
    '../src/lib/bazaar/service.ts',
    '../src/components/bazaar/browse.tsx',
    '../src/components/bazaar/listing.tsx',
    '../src/components/bazaar/seller.tsx',
    '../src/components/bazaar/order.tsx',
    '../src/components/bazaar/sell.tsx',
    '../src/components/bazaar/usd-estimate.tsx',
    '../src/components/bazaar/use-xmr-usd.ts'
  ]
  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    assert.equal(source.includes('168.40'), false, file)
    assert.equal(source.includes('XMR_USD_RATE'), false, file)
  }
  const hook = readFileSync(new URL('../src/components/bazaar/use-xmr-usd.ts', import.meta.url), 'utf8')
  const ticker = readFileSync(new URL('../src/components/xmr-ticker.tsx', import.meta.url), 'utf8')
  assert.match(hook, /\/api\/xmr-price/)
  assert.match(ticker, /\/api\/xmr-price/)
})

test('custom categories validate, dedupe, and attach to a new listing', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  delete process.env.DATABASE_URL
  delete process.env.POSTGRES_URL
  process.env.BAZAAR_DB_PATH = dbPath
  resetDbFiles()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const categories = await import('../src/lib/bazaar/categories.ts')
    const service = await import('../src/lib/bazaar/service.ts')
    await db.bazaarStore()

    const listed = await categories.listCategories()
    assert.equal(listed.some(item => item.slug === 'products' && item.isDefault), true)
    assert.equal(listed.some(item => item.name === 'Digital Downloads'), true)

    const seller = await db.sqlGet<{
      id: string
      username: string
      pgp_public_key: string | null
      pgp_fingerprint: string | null
      xmr_address: string | null
      bio: string
      bonded: number
      bond_xmr: string
      completed_trades: number
    }>(
      'select id, username, pgp_public_key, pgp_fingerprint, xmr_address, bio, bonded, bond_xmr, completed_trades from users where username = ?',
      ['demo_seller']
    )
    assert.ok(seller)

    await assert.rejects(() => categories.createCategory(seller.id, 'x'), /2 to 36/)
    await assert.rejects(() => categories.createCategory(seller.id, 'Bad<script>'), /letters, numbers/)
    assert.equal(normalizeCategoryName('  Rare   Seeds  '), 'Rare Seeds')
    assert.equal(categorySlug('Rare Seeds'), 'rare-seeds')

    const created = await categories.createCategory(seller.id, 'Rare Seeds')
    assert.equal(created.created, true)
    assert.equal(created.category.slug, 'rare-seeds')
    const again = await categories.createCategory(seller.id, 'rare seeds')
    assert.equal(again.created, false)
    assert.equal(again.category.slug, 'rare-seeds')
    const core = await categories.createCategory(seller.id, 'Products')
    assert.equal(core.created, false)
    assert.equal(core.category.slug, 'products')

    const listingId = await service.createListing(seller, {
      title: 'Heirloom seed tin',
      summary: 'Sealed tin of saved seed.',
      description: 'A small tin of saved vegetable seed packed without a name on the label. Sample listing for category tests.',
      category: 'rare-seeds',
      deliveryType: 'physical',
      priceXmr: '0.11',
      xmrAddress: seller.xmr_address,
      paymentDirect: true,
      paymentEscrow: false,
      stock: 3,
      image: PNG_1X1
    })
    const listing = await service.getListing(listingId)
    assert.equal(listing?.category, 'rare-seeds')
    assert.equal(listing?.stock, 3)
    assert.equal(listing?.image?.startsWith('data:image/png;base64,'), true)
    assert.equal(listing?.photoCount, 1)
    assert.equal(listing?.images.length, 1)

    const inlineId = await service.createListing(seller, {
      title: 'Field notebook',
      summary: 'Blank notebook for seed notes.',
      description: 'A pocket notebook with blank pages. Created with an inline custom category for the marketplace tests.',
      newCategory: 'Garden Notes',
      deliveryType: 'physical',
      priceXmr: '0.07',
      xmrAddress: seller.xmr_address,
      paymentDirect: true
    })
    const inline = await service.getListing(inlineId)
    assert.equal(inline?.category, 'garden-notes')

    const filtered = await service.searchListings({ category: 'rare-seeds' })
    assert.equal(filtered.some(item => item.id === listingId), true)
    const counts = await categories.listCategories()
    assert.equal(counts.find(item => item.slug === 'rare-seeds')?.listingCount, 1)

    await assert.rejects(
      () =>
        service.createListing(seller, {
          title: 'Unsafe photo listing',
          summary: 'Should not accept an SVG photo.',
          description: 'This listing tries to attach an SVG data URL, which the marketplace must reject.',
          category: 'products',
          deliveryType: 'physical',
          priceXmr: '0.09',
          xmrAddress: seller.xmr_address,
          image: 'data:image/svg+xml;base64,PHN2Zy8+'
        }),
      /PNG, JPEG, or WebP/
    )

    const fiveId = await service.createListing(seller, {
      title: 'Five photo pouch',
      summary: 'A pouch shown from five angles.',
      description: 'Five compressed listing photos for the marketplace gallery tests. Sample listing only.',
      category: 'products',
      deliveryType: 'physical',
      priceXmr: '0.19',
      xmrAddress: seller.xmr_address,
      images: [PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1]
    })
    const five = await service.getListing(fiveId)
    assert.equal(five?.images.length, 5)
    assert.equal(five?.photoCount, 5)
    assert.equal(five?.image, five?.images[0])

    await assert.rejects(
      () =>
        service.createListing(seller, {
          title: 'Too many photos',
          summary: 'This listing tries to attach six photos.',
          description: 'The marketplace must reject a sixth listing photo with a client error.',
          category: 'products',
          deliveryType: 'physical',
          priceXmr: '0.09',
          xmrAddress: seller.xmr_address,
          images: [PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1]
        }),
      /at most 5 photos/
    )
    await assert.rejects(
      () =>
        service.createListing(seller, {
          title: 'SVG in the gallery',
          summary: 'This listing hides an SVG among photos.',
          description: 'An SVG inside the images array must be rejected the same way as a single SVG photo.',
          category: 'products',
          deliveryType: 'physical',
          priceXmr: '0.09',
          xmrAddress: seller.xmr_address,
          images: [PNG_1X1, 'data:image/svg+xml;base64,PHN2Zy8+']
        }),
      /PNG, JPEG, or WebP/
    )

    const legacyId = await service.createListing(seller, {
      title: 'Legacy cover photo',
      summary: 'Created with the old single image field.',
      description: 'Existing clients that still send one image field should keep working as the cover photo.',
      category: 'products',
      deliveryType: 'physical',
      priceXmr: '0.13',
      xmrAddress: seller.xmr_address,
      image: PNG_1X1
    })
    await db.sqlRun('update listings set images_json = null where id = ?', [legacyId])
    const legacy = await service.getListing(legacyId)
    assert.equal(legacy?.images.length, 1)
    assert.equal(legacy?.image?.startsWith('data:image/png;base64,'), true)

    const auth = await import('../src/lib/bazaar/auth.ts')
    const route = await import('../src/app/api/bazaar/[...path]/route.ts')
    const token = await auth.createSession(seller.id)
    const postListing = async (body: Record<string, unknown>) => {
      const request = new Request('http://127.0.0.1/api/bazaar/listings', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `lb_bazaar=${token}`,
          origin: 'http://127.0.0.1',
          host: '127.0.0.1',
          'sec-fetch-site': 'same-origin'
        },
        body: JSON.stringify(body)
      })
      return route.POST(request, { params: Promise.resolve({ path: ['listings'] }) })
    }
    const listingBody = {
      title: 'Route photo listing',
      summary: 'Posted through the bazaar API.',
      description: 'This listing is created through the HTTP route so photo validation status codes can be checked.',
      category: 'products',
      deliveryType: 'physical',
      priceXmr: '0.15',
      xmrAddress: seller.xmr_address
    }
    const ok = await postListing({ ...listingBody, images: [PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1] })
    assert.equal(ok.status, 200)
    const tooMany = await postListing({
      ...listingBody,
      title: 'Six photo route listing',
      images: [PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1, PNG_1X1]
    })
    assert.equal(tooMany.status, 400)
    const svg = await postListing({
      ...listingBody,
      title: 'SVG route listing',
      images: [PNG_1X1, 'data:image/svg+xml;base64,PHN2Zy8+']
    })
    assert.equal(svg.status, 400)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})
