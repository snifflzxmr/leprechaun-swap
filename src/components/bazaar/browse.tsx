'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { bazaarGet, type BazaarCategory, type ListingCard } from './api'
import { AdminBadge } from './admin-badge'
import { BazaarAvatar } from './avatar'
import { ListingThumb } from './listing-thumb'
import { UsdEstimate } from './usd-estimate'

export function BazaarBrowse() {
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('newest')
  const [escrow, setEscrow] = useState(false)
  const [bonded, setBonded] = useState(false)
  const [pgp, setPgp] = useState(false)
  const [listings, setListings] = useState<ListingCard[]>([])
  const [categories, setCategories] = useState<BazaarCategory[]>([])
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    void bazaarGet<{ categories: BazaarCategory[] }>('categories')
      .then(data => setCategories(data.categories))
      .catch(() => setCategories([]))
  }, [])

  useEffect(() => {
    const params = new URLSearchParams({ q, category, sort })
    if (escrow) params.set('escrow', '1')
    if (bonded) params.set('bonded', '1')
    if (pgp) params.set('pgp', '1')
    const handle = window.setTimeout(() => {
      void bazaarGet<{ listings: ListingCard[] }>(`listings?${params}`)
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
  }, [q, category, sort, escrow, bonded, pgp])

  const total = categories.reduce((sum, item) => sum + item.listingCount, 0)

  return (
    <div>
      <div className="grid gap-3 md:grid-cols-4">
        <input
          className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm md:col-span-3"
          placeholder="Search listings, sellers, or keywords"
          value={q}
          onChange={event => setQ(event.target.value)}
        />
        <select className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={sort} onChange={event => setSort(event.target.value)}>
          <option value="newest">Newest</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
          <option value="trades">Most trades</option>
        </select>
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
      </div>
      {error ? <p className="mt-4 text-sm">{error}</p> : null}
      {loaded && listings.length === 0 && !error ? (
        <p className="text-txt-med-contrast mt-5 text-sm">
          {q || category || escrow || bonded || pgp
            ? 'No listings match these filters.'
            : 'No listings yet. Sign in and publish the first listing.'}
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
              {listing.rating ? <span>{listing.rating}★</span> : null}
              {listing.escrowEnabled ? <span className="rounded-full border border-[var(--hairline)] px-2 py-0.5">Escrow</span> : null}
              {listing.bonded ? <span className="rounded-full border border-[var(--hairline)] px-2 py-0.5">Bonded</span> : null}
              {listing.pgpVerified ? <span className="rounded-full border border-[var(--hairline)] px-2 py-0.5">PGP</span> : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
