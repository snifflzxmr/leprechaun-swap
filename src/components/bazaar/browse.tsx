'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { bazaarGet } from './api'

type Listing = {
  id: string
  title: string
  summary: string
  category: string
  priceXmr: string
  usd: string
  seller: string
  bonded: boolean
  escrowEnabled: boolean
  completedTrades: number
  deliveryType: string
}

const CATEGORIES = [
  ['', 'All'],
  ['products', 'Products'],
  ['services', 'Services'],
  ['digital', 'Digital Downloads'],
  ['jobs', 'Jobs / Hire'],
  ['auctions', 'Auctions'],
  ['local', 'Local / Rentals']
]

export function BazaarBrowse() {
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('newest')
  const [pay, setPay] = useState('')
  const [listings, setListings] = useState<Listing[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    const params = new URLSearchParams({ q, category, sort, pay })
    const handle = window.setTimeout(() => {
      void bazaarGet<{ listings: Listing[] }>(`listings?${params}`)
        .then(data => {
          setListings(data.listings)
          setError('')
        })
        .catch(err => setError(err instanceof Error ? err.message : 'Could not load listings'))
    }, 150)
    return () => window.clearTimeout(handle)
  }, [q, category, sort, pay])

  return (
    <div>
      <div className="grid gap-3 md:grid-cols-4">
        <input
          className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm md:col-span-2"
          placeholder="Search listings"
          value={q}
          onChange={event => setQ(event.target.value)}
        />
        <select className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={sort} onChange={event => setSort(event.target.value)}>
          <option value="newest">Newest</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
          <option value="trusted">Most Trusted</option>
        </select>
        <select className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={pay} onChange={event => setPay(event.target.value)}>
          <option value="">Any payment mode</option>
          <option value="direct">Direct XMRPay</option>
          <option value="escrow">2-of-3 Escrow</option>
          <option value="bonded">Bonded Sellers</option>
        </select>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {CATEGORIES.map(([id, label]) => (
          <button
            key={id || 'all'}
            className={`rounded-full border px-3 py-1 text-sm ${category === id ? 'border-[var(--lp-gold)]' : 'border-[var(--hairline)]'}`}
            onClick={() => setCategory(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {error ? <p className="mt-4 text-sm">{error}</p> : null}
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {listings.map(listing => (
          <Link key={listing.id} href={`/bazaar/listing/${listing.id}`} className="rounded-2xl border border-[var(--hairline)] p-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-txt-high-contrast text-lg font-semibold">{listing.title}</h2>
              <div className="text-right">
                <div className="font-semibold">{listing.priceXmr} XMR</div>
                <div className="text-txt-med-contrast text-xs">{listing.usd} est.</div>
              </div>
            </div>
            <p className="text-txt-med-contrast mt-2 text-sm">{listing.summary}</p>
            <p className="mt-3 text-xs">
              {listing.seller}
              {listing.bonded ? ' · Bonded' : ''}
              {listing.escrowEnabled ? ' · Escrow' : ' · Direct XMRPay'}
              {` · ${listing.completedTrades} trades`}
            </p>
          </Link>
        ))}
      </div>
    </div>
  )
}
