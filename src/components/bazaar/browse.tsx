'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { bazaarDelete, bazaarGet, bazaarPost, type BazaarCategory, type ListingCard, type Me } from './api'
import { AdminBadge } from './admin-badge'
import { BazaarAvatar } from './avatar'
import { ListingThumb } from './listing-thumb'
import { ShareListingButton } from './share-listing'
import { StarRating } from './stars'
import { UsdEstimate } from './usd-estimate'

function readParam(params: URLSearchParams, key: string, fallback = '') {
  return params.get(key) ?? fallback
}

export function BazaarBrowse() {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('newest')
  const [escrow, setEscrow] = useState(false)
  const [bonded, setBonded] = useState(false)
  const [pgp, setPgp] = useState(false)
  const [region, setRegion] = useState('')
  const [minXmr, setMinXmr] = useState('')
  const [maxXmr, setMaxXmr] = useState('')
  const [paymentMode, setPaymentMode] = useState('all')
  const [listings, setListings] = useState<ListingCard[]>([])
  const [categories, setCategories] = useState<BazaarCategory[]>([])
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [ready, setReady] = useState(false)
  const [me, setMe] = useState<Me | null>(null)
  const [saved, setSaved] = useState<Set<string>>(new Set())

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setQ(readParam(params, 'q'))
    setCategory(readParam(params, 'category'))
    setSort(readParam(params, 'sort', 'newest') || 'newest')
    setEscrow(params.get('escrow') === '1')
    setBonded(params.get('bonded') === '1')
    setPgp(params.get('pgp') === '1')
    setRegion(readParam(params, 'region'))
    setMinXmr(readParam(params, 'minXmr'))
    setMaxXmr(readParam(params, 'maxXmr'))
    setPaymentMode(readParam(params, 'paymentMode', 'all') || 'all')
    setReady(true)
    void bazaarGet<Me>('me')
      .then(async data => {
        setMe(data)
        if (!data.user) return
        const watch = await bazaarGet<{ listings: Array<{ id: string }> }>('watchlist')
        setSaved(new Set(watch.listings.map(item => item.id)))
      })
      .catch(() => setMe({ user: null }))
  }, [])

  useEffect(() => {
    void bazaarGet<{ categories: BazaarCategory[] }>('categories')
      .then(data => setCategories(data.categories))
      .catch(() => setCategories([]))
  }, [])

  const query = useMemo(() => {
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (category) params.set('category', category)
    if (sort && sort !== 'newest') params.set('sort', sort)
    if (region) params.set('region', region)
    if (minXmr) params.set('minXmr', minXmr)
    if (maxXmr) params.set('maxXmr', maxXmr)
    if (paymentMode && paymentMode !== 'all') params.set('paymentMode', paymentMode)
    if (escrow) params.set('escrow', '1')
    if (bonded) params.set('bonded', '1')
    if (pgp) params.set('pgp', '1')
    return params
  }, [q, category, sort, region, minXmr, maxXmr, paymentMode, escrow, bonded, pgp])

  useEffect(() => {
    if (!ready) return
    const handle = window.setTimeout(() => {
      const next = query.toString()
      router.replace(next ? `/bazaar?${next}` : '/bazaar', { scroll: false })
      void bazaarGet<{ listings: ListingCard[] }>(`listings?${query}`)
        .then(data => {
          setListings(data.listings)
          setError('')
          setLoaded(true)
        })
        .catch(err => {
          setError(err instanceof Error ? err.message : 'Could not load listings')
          setLoaded(true)
        })
    }, 150)
    return () => window.clearTimeout(handle)
  }, [query, ready, router])

  const total = categories.reduce((sum, item) => sum + item.listingCount, 0)
  const filtersOn = Boolean(q || category || escrow || bonded || pgp || region || minXmr || maxXmr || (paymentMode && paymentMode !== 'all') || (sort && sort !== 'newest'))

  function clearFilters() {
    setQ('')
    setCategory('')
    setSort('newest')
    setEscrow(false)
    setBonded(false)
    setPgp(false)
    setRegion('')
    setMinXmr('')
    setMaxXmr('')
    setPaymentMode('all')
  }

  async function toggleSave(listingId: string) {
    if (!me?.user) {
      router.push('/bazaar/login')
      return
    }
    try {
      if (saved.has(listingId)) {
        await bazaarDelete(`watchlist/${listingId}`)
        setSaved(current => {
          const next = new Set(current)
          next.delete(listingId)
          return next
        })
      } else {
        await bazaarPost(`watchlist/${listingId}`)
        setSaved(current => new Set(current).add(listingId))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update saved listings')
    }
  }

  return (
    <div>
      <div className="grid gap-3 md:grid-cols-4">
        <input
          className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm md:col-span-2"
          placeholder="Search listings, sellers, or keywords"
          value={q}
          onChange={event => setQ(event.target.value)}
        />
        <select className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={sort} onChange={event => setSort(event.target.value)}>
          <option value="newest">Newest</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
          <option value="rating">Top rated</option>
          <option value="trades">Most trades</option>
        </select>
        <select
          className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
          value={paymentMode}
          onChange={event => setPaymentMode(event.target.value)}
        >
          <option value="all">All payments</option>
          <option value="escrow">Escrow</option>
          <option value="direct">Direct</option>
        </select>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <input
          className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
          placeholder="Ships from / region"
          value={region}
          onChange={event => setRegion(event.target.value)}
        />
        <input
          className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
          placeholder="Min XMR"
          inputMode="decimal"
          value={minXmr}
          onChange={event => setMinXmr(event.target.value)}
        />
        <input
          className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
          placeholder="Max XMR"
          inputMode="decimal"
          value={maxXmr}
          onChange={event => setMaxXmr(event.target.value)}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          className={`rounded-full border px-3 py-1 text-sm ${category === '' ? 'border-[var(--lp-gold)] bg-[var(--lp-emerald)]/10' : 'border-[var(--hairline)]'}`}
          onClick={() => setCategory('')}
        >
          All · {total}
        </button>
        {categories.map(item => (
          <button
            key={item.slug}
            className={`rounded-full border px-3 py-1 text-sm ${category === item.slug ? 'border-[var(--lp-gold)] bg-[var(--lp-emerald)]/10' : 'border-[var(--hairline)]'}`}
            onClick={() => setCategory(item.slug)}
          >
            {item.name} · {item.listingCount}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {(
          [
            [escrow, setEscrow, 'Escrow enabled'],
            [bonded, setBonded, 'Bonded sellers'],
            [pgp, setPgp, 'PGP verified']
          ] as const
        ).map(([on, setOn, label]) => (
          <button
            key={label}
            className={`rounded-full border px-3 py-1 text-sm ${on ? 'border-[var(--lp-gold)] bg-[var(--lp-gold)]/15' : 'border-[var(--hairline)]'}`}
            onClick={() => setOn(!on)}
          >
            {label}
          </button>
        ))}
        {filtersOn ? (
          <button className="rounded-full border border-[var(--hairline)] px-3 py-1 text-sm" onClick={clearFilters}>
            Clear filters
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-4 text-sm">{error}</p> : null}
      {loaded && listings.length === 0 && !error ? (
        <p className="text-txt-med-contrast mt-5 text-sm">
          {filtersOn ? 'No listings match these filters.' : 'No listings yet. Sign in and publish the first listing.'}
        </p>
      ) : null}
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {listings.map(listing => (
          <article key={listing.id} className="overflow-hidden rounded-2xl border border-[var(--hairline)]">
            <Link href={`/bazaar/listing/${listing.id}`} className="block">
              <ListingThumb image={listing.image} title={listing.title} photoCount={listing.photoCount} />
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-txt-high-contrast text-lg font-semibold">{listing.title}</h2>
                  <div className="text-right">
                    <div className="font-semibold">{listing.priceXmr} XMR</div>
                    <UsdEstimate amount={listing.priceXmr} suffix=" est." className="text-txt-med-contrast text-xs" />
                  </div>
                </div>
                <p className="text-txt-med-contrast mt-2 text-sm">{listing.summary}</p>
              </div>
            </Link>
            <div className="flex flex-wrap items-center gap-2 px-4 pb-4 text-xs">
              <BazaarAvatar username={listing.seller} avatarUrl={listing.sellerAvatarUrl} size={22} />
              <Link className="underline" href={`/bazaar/seller/${listing.seller}`}>
                {listing.seller}
              </Link>
              {listing.sellerIsAdmin ? <AdminBadge size="sm" /> : null}
              <span>{listing.completedTrades} trades</span>
              <StarRating rating={listing.sellerAvgRating ?? listing.rating} count={listing.sellerReviewCount ?? listing.reviewCount} />
              {listing.escrowEnabled ? <span className="rounded-full border border-[var(--hairline)] px-2 py-0.5">Escrow</span> : null}
              {listing.bonded ? <span className="rounded-full border border-[var(--hairline)] px-2 py-0.5">Bonded</span> : null}
              {listing.pgpVerified ? <span className="rounded-full border border-[var(--hairline)] px-2 py-0.5">PGP</span> : null}
              <span className="ml-auto flex items-center gap-2">
                <ShareListingButton compact id={listing.id} title={listing.title} priceXmr={listing.priceXmr} />
                <button className="underline" onClick={() => void toggleSave(listing.id)}>
                  {saved.has(listing.id) ? 'Saved' : 'Save'}
                </button>
              </span>
              {me?.user?.isAdmin ? (
                <button
                  className="underline"
                  onClick={() =>
                    void bazaarPost(`admin/listings/${listing.id}/hide`)
                      .then(() => setListings(current => current.filter(item => item.id !== listing.id)))
                      .catch(err => setError(err instanceof Error ? err.message : 'Could not hide listing'))
                  }
                >
                  Hide
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
