'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { bazaarGet, bazaarPost } from './api'
import { AdminBadge } from './admin-badge'
import { BazaarAvatar } from './avatar'
import { ListingGallery } from './listing-gallery'
import { UsdEstimate } from './usd-estimate'

type Listing = {
  id: string
  title: string
  summary: string
  description: string
  category: string
  deliveryType: string
  priceXmr: string
  paymentDirect: boolean
  paymentEscrow: boolean
  seller: string
  sellerIsAdmin: boolean
  sellerAvatarUrl: string | null
  bonded: boolean
  completedTrades: number
  pgpVerified: boolean
  rating: string | null
  reviewCount: number
  auction: boolean
  auctionEndsAt: string | null
  shipsFrom: string | null
  image: string | null
  images: string[]
  photoCount: number
  stock: number
  bids: Array<{ amount_xmr: string; username: string }>
}

type Mediator = { id: string; display_name: string }

export function BazaarListing({ id }: { id: string }) {
  const router = useRouter()
  const [listing, setListing] = useState<Listing | null>(null)
  const [mediators, setMediators] = useState<Mediator[]>([])
  const [mode, setMode] = useState<'direct' | 'escrow'>('direct')
  const [mediatorId, setMediatorId] = useState('')
  const [bid, setBid] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setListing(null)
    setError('')
    void bazaarGet<{ listing: Listing }>(`listings/${id}`)
      .then(data => {
        setListing(data.listing)
        setMode(data.listing.paymentDirect ? 'direct' : 'escrow')
      })
      .catch(err => setError(err instanceof Error && err.message !== 'not found' ? err.message : 'Listing not found.'))
    void bazaarGet<{ mediators: Mediator[] }>('mediators').then(data => {
      setMediators(data.mediators)
      setMediatorId(data.mediators[0]?.id ?? '')
    })
  }, [id])

  if (!listing) return <p>{error || 'Loading listing…'}</p>

  return (
    <article className="grid gap-6 md:grid-cols-[1.4fr_0.8fr]">
      <div>
        <ListingGallery images={listing.images?.length ? listing.images : listing.image ? [listing.image] : []} title={listing.title} />
        <p className="text-txt-med-contrast mt-4 text-xs uppercase">{listing.category}</p>
        <h2 className="text-txt-high-contrast mt-1 text-2xl font-bold">{listing.title}</h2>
        <p className="mt-3 whitespace-pre-wrap text-sm">{listing.description}</p>
        <p className="text-txt-med-contrast mt-4 text-sm">
          Delivery: {listing.deliveryType.replace('_', ' ')}
          {listing.shipsFrom ? ` · ${listing.shipsFrom}` : ''}
          {` · ${listing.stock} in stock`}
        </p>
        {listing.auction ? (
          <div className="mt-4 rounded-2xl border border-[var(--hairline)] p-4">
            <p className="text-sm">Auction ends {listing.auctionEndsAt ? new Date(listing.auctionEndsAt).toUTCString() : '—'}</p>
            <ul className="mt-2 text-sm">
              {listing.bids.map(item => (
                <li key={`${item.username}-${item.amount_xmr}`}>
                  {item.username}: {item.amount_xmr} XMR
                  <UsdEstimate amount={item.amount_xmr} suffix=" est." className="text-txt-med-contrast ml-1 text-xs" />
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={bid} onChange={event => setBid(event.target.value)} placeholder="Bid in XMR" />
              <button
                className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
                onClick={() => {
                  void bazaarPost('bids', { listingId: listing.id, amountXmr: bid })
                    .then(() => window.location.reload())
                    .catch(err => setError(err instanceof Error ? err.message : 'Bid failed'))
                }}
              >
                Place bid
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <aside className="rounded-2xl border border-[var(--hairline)] p-4">
        <div className="text-2xl font-semibold">{listing.priceXmr} XMR</div>
        <UsdEstimate amount={listing.priceXmr} suffix=" reference estimate" className="text-txt-med-contrast text-sm" />
        <p className="mt-3 flex items-center gap-2 text-sm">
          <BazaarAvatar username={listing.seller} avatarUrl={listing.sellerAvatarUrl} size={32} />
          <Link className="underline" href={`/bazaar/seller/${listing.seller}`}>
            {listing.seller}
          </Link>
          {listing.sellerIsAdmin ? <AdminBadge size="sm" /> : null}
        </p>
        <p className="mt-2 text-sm">
          <Link className="underline" href={`/bazaar/messages?to=${encodeURIComponent(listing.seller)}&listing=${encodeURIComponent(listing.id)}`}>
            Message seller
          </Link>
        </p>
        <ul className="mt-2 space-y-1 text-sm">
          {listing.bonded ? <li>Bonded seller</li> : null}
          {listing.paymentEscrow ? <li>Escrow enabled</li> : null}
          <li>{listing.completedTrades} completed trades</li>
          {listing.rating ? (
            <li>
              {listing.rating}★ from {listing.reviewCount} reviews
            </li>
          ) : null}
          {listing.pgpVerified ? <li>PGP verified</li> : null}
        </ul>
        {!listing.auction ? (
          <div className="mt-4 space-y-2">
            {listing.paymentDirect ? (
              <label className="flex gap-2 text-sm">
                <input type="radio" checked={mode === 'direct'} onChange={() => setMode('direct')} /> Direct XMRPay
              </label>
            ) : null}
            {listing.paymentEscrow ? (
              <label className="flex gap-2 text-sm">
                <input type="radio" checked={mode === 'escrow'} onChange={() => setMode('escrow')} /> 2-of-3 escrow
              </label>
            ) : null}
            {mode === 'escrow' ? (
              mediators.length === 0 ? (
                <p className="text-txt-med-contrast text-sm">No mediators are listed yet. Use direct XMRPay, or check back after a mediator registers.</p>
              ) : (
                <select className="w-full rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={mediatorId} onChange={event => setMediatorId(event.target.value)}>
                  {mediators.map(mediator => (
                    <option key={mediator.id} value={mediator.id}>
                      {mediator.display_name}
                    </option>
                  ))}
                </select>
              )
            ) : null}
            <button
              className="w-full rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white"
              onClick={() => {
                void bazaarPost<{ id: string }>('orders', { listingId: listing.id, paymentMode: mode, mediatorId })
                  .then(data => router.push(`/bazaar/orders/${data.id}`))
                  .catch(err => setError(err instanceof Error ? err.message : 'Checkout failed'))
              }}
            >
              Checkout
            </button>
          </div>
        ) : (
          <p className="text-txt-med-contrast mt-4 text-sm">The winning bidder checks out after the auction ends.</p>
        )}
        {error ? <p className="mt-3 text-sm">{error}</p> : null}
        <p className="text-txt-med-contrast mt-4 text-xs">Payment goes to the seller&apos;s Monero address. Confirm the amount and address before you send XMR.</p>
      </aside>
    </article>
  )
}
