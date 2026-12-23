'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { bazaarGet, bazaarPatch, bazaarPost, type BazaarCategory, type ListingCard, type Me } from './api'
import { CategoryPicker } from './category-picker'
import { listingCoverSrc } from './listing-image'
import { ListingPhotos } from './listing-photos'
import { ListingThumb } from './listing-thumb'
import { UsdEstimate } from './usd-estimate'

type SellerListing = ListingCard & {
  status: string
  description: string
  shipsFrom: string | null
  auctionEndsAt: string | null
  images: string[]
  paymentDirect: boolean
  paymentEscrow: boolean
}

type OrderRow = { id: string; title: string; status: string; amount_xmr: string; seller_id: string; listing_id?: string }

const emptyForm = {
  title: '',
  summary: '',
  description: '',
  category: 'products',
  deliveryType: 'physical',
  priceXmr: '',
  stock: '1',
  xmrAddress: '',
  paymentDirect: true,
  paymentEscrow: false,
  digitalContent: '',
  shipsFrom: '',
  auctionEndsAt: '',
  images: [] as string[],
  status: 'active'
}

export function BazaarSell() {
  const router = useRouter()
  const [me, setMe] = useState<Me | null>(null)
  const [categories, setCategories] = useState<BazaarCategory[]>([])
  const [listings, setListings] = useState<SellerListing[]>([])
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(emptyForm)

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm(current => ({ ...current, [key]: value }))
  }

  async function reload() {
    const [mine, orderData, categoryData] = await Promise.all([
      bazaarGet<{ listings: SellerListing[] }>('my-listings'),
      bazaarGet<{ orders: OrderRow[] }>('orders?role=seller'),
      bazaarGet<{ categories: BazaarCategory[] }>('categories')
    ])
    setListings(mine.listings)
    setOrders(orderData.orders)
    setCategories(categoryData.categories)
  }

  useEffect(() => {
    void bazaarGet<Me>('me').then(data => {
      setMe(data)
      if (data.user) void reload().catch(err => setError(err instanceof Error ? err.message : 'Could not load seller dashboard'))
    })
    void bazaarGet<{ categories: BazaarCategory[] }>('categories').then(data => {
      setCategories(data.categories)
      if (data.categories[0] && !form.category) set('category', data.categories[0].slug)
    })
    // Initial dashboard load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function startEdit(listing: SellerListing) {
    setEditingId(listing.id)
    setForm({
      title: listing.title,
      summary: listing.summary,
      description: listing.description,
      category: listing.category,
      deliveryType: listing.deliveryType,
      priceXmr: listing.priceXmr,
      stock: String(listing.stock ?? 1),
      xmrAddress: '',
      paymentDirect: listing.paymentDirect,
      paymentEscrow: listing.paymentEscrow,
      digitalContent: '',
      shipsFrom: listing.shipsFrom ?? '',
      auctionEndsAt: listing.auctionEndsAt ?? '',
      images: listing.images?.length ? listing.images : listing.image ? [listing.image] : [],
      status: listing.status === 'paused' || listing.status === 'sold' ? listing.status : 'active'
    })
  }

  if (me && !me.user) {
    return (
      <p className="text-sm">
        <Link className="underline" href="/bazaar/login">
          Sign in
        </Link>{' '}
        to create a listing.
      </p>
    )
  }

  return (
    <div className="grid gap-8 pb-28 lg:grid-cols-[1.1fr_0.9fr]">
      <form
        className="grid max-w-xl gap-2"
        onSubmit={event => {
          event.preventDefault()
          const payload = {
            ...form,
            stock: Number(form.stock),
            images: form.images,
            image: form.images[0] ?? null
          }
          const action = editingId
            ? bazaarPatch(`listings/${editingId}`, payload)
            : bazaarPost<{ id: string }>('listings', payload).then(data => router.push(`/bazaar/listing/${data.id}`))
          void action
            .then(() => {
              if (editingId) {
                setEditingId(null)
                setForm(emptyForm)
                return reload()
              }
            })
            .catch(err => setError(err instanceof Error ? err.message : 'Could not save listing'))
        }}
      >
        <h2 className="text-xl font-semibold">{editingId ? 'Edit listing' : 'Create a listing'}</h2>
        <p className="text-txt-med-contrast text-sm">Funds go to your Monero address. This site never holds the payment.</p>
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Title" value={form.title} onChange={event => set('title', event.target.value)} />
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Short summary" value={form.summary} onChange={event => set('summary', event.target.value)} />
        <textarea className="min-h-28 rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Description" value={form.description} onChange={event => set('description', event.target.value)} />
        <CategoryPicker
          categories={categories}
          value={form.category}
          onChange={slug => set('category', slug)}
          onCreated={category => setCategories(current => (current.some(item => item.slug === category.slug) ? current : [...current, category]))}
        />
        <select className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={form.deliveryType} onChange={event => set('deliveryType', event.target.value)}>
          <option value="physical">Physical</option>
          <option value="digital_instant">Digital Instant</option>
          <option value="service">Service</option>
          <option value="local">Local</option>
        </select>
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Price in XMR" value={form.priceXmr} onChange={event => set('priceXmr', event.target.value)} />
        {form.priceXmr ? <UsdEstimate amount={form.priceXmr} suffix=" est." className="text-txt-med-contrast text-xs" /> : null}
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Stock" value={form.stock} onChange={event => set('stock', event.target.value)} />
        {editingId ? null : (
          <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Your Monero address" value={form.xmrAddress} onChange={event => set('xmrAddress', event.target.value)} />
        )}
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Ships from (optional)" value={form.shipsFrom} onChange={event => set('shipsFrom', event.target.value)} />
        {form.category === 'auctions' ? (
          <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Auction end (ISO time)" value={form.auctionEndsAt} onChange={event => set('auctionEndsAt', event.target.value)} />
        ) : null}
        {form.deliveryType === 'digital_instant' && !editingId ? (
          <textarea className="min-h-24 rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Digital content unlocked after payment verifies" value={form.digitalContent} onChange={event => set('digitalContent', event.target.value)} />
        ) : null}
        <ListingPhotos images={form.images} onChange={images => set('images', images)} onError={setError} />
        {editingId ? (
          <select className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={form.status} onChange={event => set('status', event.target.value)}>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="sold">Sold</option>
          </select>
        ) : null}
        <label className="flex gap-2 text-sm">
          <input type="checkbox" checked={form.paymentDirect} onChange={event => set('paymentDirect', event.target.checked)} /> Direct XMRPay
        </label>
        <label className="flex gap-2 text-sm">
          <input type="checkbox" checked={form.paymentEscrow} onChange={event => set('paymentEscrow', event.target.checked)} /> 2-of-3 escrow
        </label>
        <button className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white">{editingId ? 'Save listing' : 'Publish listing'}</button>
        {editingId ? (
          <button
            type="button"
            className="text-sm underline"
            onClick={() => {
              setEditingId(null)
              setForm(emptyForm)
            }}
          >
            Cancel edit
          </button>
        ) : null}
        {error ? <p className="text-sm">{error}</p> : null}
      </form>
      <div className="grid gap-6">
        <section>
          <h3 className="font-semibold">Your listings</h3>
          {listings.length === 0 ? <p className="text-txt-med-contrast mt-2 text-sm">No listings yet. Publish one from the form.</p> : null}
          <ul className="mt-3 space-y-3">
            {listings.map(listing => (
              <li key={listing.id} className="rounded-2xl border border-[var(--hairline)] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <Link href={`/bazaar/listing/${listing.id}`} className="shrink-0">
                      <ListingThumb compact image={listing.image} title={listing.title} photoCount={listing.photoCount} />
                    </Link>
                    <div>
                    <Link className="font-semibold underline" href={`/bazaar/listing/${listing.id}`}>
                      {listing.title}
                    </Link>
                    <p className="text-txt-med-contrast mt-1 text-xs">
                      {listing.priceXmr} XMR
                      <UsdEstimate amount={listing.priceXmr} suffix=" est." className="ml-1" /> · {listing.status} · stock {listing.stock}
                    </p>
                    </div>
                  </div>
                  <button className="rounded-xl border border-[var(--hairline)] px-3 py-1 text-sm" onClick={() => startEdit(listing)}>
                    Edit
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {listing.status === 'active' ? (
                    <button className="text-sm underline" onClick={() => void bazaarPost('listings/pause', { listingId: listing.id }).then(reload)}>
                      Pause
                    </button>
                  ) : listing.status !== 'removed' ? (
                    <button className="text-sm underline" onClick={() => void bazaarPost('listings/resume', { listingId: listing.id }).then(reload)}>
                      Resume
                    </button>
                  ) : null}
                  {listing.status !== 'sold' && listing.status !== 'removed' ? (
                    <button className="text-sm underline" onClick={() => void bazaarPost('listings/sold', { listingId: listing.id }).then(reload)}>
                      Mark sold
                    </button>
                  ) : null}
                  {listing.status !== 'removed' ? (
                    <button
                      className="text-sm underline"
                      onClick={() => {
                        if (!window.confirm('Delete this listing? This cannot be undone.')) return
                        void bazaarPost('listings/delete', { listingId: listing.id })
                          .then(reload)
                          .catch(err => setError(err instanceof Error ? err.message : 'Could not delete listing'))
                      }}
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="font-semibold">Incoming orders</h3>
          {orders.filter(order => !me?.user?.id || order.seller_id === me.user.id).length === 0 ? (
            <p className="text-txt-med-contrast mt-2 text-sm">No incoming orders yet.</p>
          ) : null}
          <ul className="mt-3 space-y-2 text-sm">
            {orders
              .filter(order => !me?.user?.id || order.seller_id === me.user.id)
              .map(order => (
              <li key={order.id} className="rounded-xl border border-[var(--hairline)] p-3">
                <div className="flex items-start gap-3">
                  <Link href={`/bazaar/orders/${order.id}`} className="shrink-0">
                    <ListingThumb compact image={listingCoverSrc(order.listing_id)} title={order.title} />
                  </Link>
                  <div>
                    <Link className="underline" href={`/bazaar/orders/${order.id}`}>
                      {order.title}
                    </Link>
                    <p className="text-txt-med-contrast mt-1 text-xs">
                      {order.amount_xmr} XMR · {order.status.replaceAll('_', ' ')}
                    </p>
                  </div>
                </div>
                {order.status === 'payment_verified' ? (
                  <button className="mt-2 rounded-xl border border-[var(--hairline)] px-3 py-1 text-sm" onClick={() => void bazaarPost('orders/fulfill', { orderId: order.id }).then(reload)}>
                    Mark Shipped / Fulfilled
                  </button>
                ) : null}
              </li>
              ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
