'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { bazaarPost } from './api'

export function BazaarSell() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    title: '',
    summary: '',
    description: '',
    category: 'products',
    deliveryType: 'physical',
    priceXmr: '',
    xmrAddress: '',
    paymentDirect: true,
    paymentEscrow: false,
    digitalContent: '',
    shipsFrom: '',
    auctionEndsAt: ''
  })

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm(current => ({ ...current, [key]: value }))
  }

  return (
    <form
      className="grid max-w-xl gap-2"
      onSubmit={event => {
        event.preventDefault()
        void bazaarPost<{ id: string }>('listings', form)
          .then(data => router.push(`/bazaar/listing/${data.id}`))
          .catch(err => setError(err instanceof Error ? err.message : 'Could not create listing'))
      }}
    >
      <h2 className="text-xl font-semibold">Create a listing</h2>
      <p className="text-txt-med-contrast text-sm">Funds go to your Monero address. This site never holds the payment.</p>
      <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Title" value={form.title} onChange={event => set('title', event.target.value)} />
      <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Short summary" value={form.summary} onChange={event => set('summary', event.target.value)} />
      <textarea className="min-h-28 rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Description" value={form.description} onChange={event => set('description', event.target.value)} />
      <select className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={form.category} onChange={event => set('category', event.target.value)}>
        <option value="products">Products</option>
        <option value="services">Services</option>
        <option value="digital">Digital Downloads</option>
        <option value="jobs">Jobs / Hire</option>
        <option value="auctions">Auctions</option>
        <option value="local">Local / Rentals</option>
      </select>
      <select className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={form.deliveryType} onChange={event => set('deliveryType', event.target.value)}>
        <option value="physical">Physical</option>
        <option value="digital_instant">Digital Instant</option>
        <option value="service">Service</option>
        <option value="local">Local</option>
      </select>
      <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Price in XMR" value={form.priceXmr} onChange={event => set('priceXmr', event.target.value)} />
      <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Your Monero address" value={form.xmrAddress} onChange={event => set('xmrAddress', event.target.value)} />
      <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Ships from (optional)" value={form.shipsFrom} onChange={event => set('shipsFrom', event.target.value)} />
      {form.category === 'auctions' ? (
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Auction end (ISO time)" value={form.auctionEndsAt} onChange={event => set('auctionEndsAt', event.target.value)} />
      ) : null}
      {form.deliveryType === 'digital_instant' ? (
        <textarea className="min-h-24 rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Digital content unlocked after payment verifies" value={form.digitalContent} onChange={event => set('digitalContent', event.target.value)} />
      ) : null}
      <label className="flex gap-2 text-sm">
        <input type="checkbox" checked={form.paymentDirect} onChange={event => set('paymentDirect', event.target.checked)} /> Direct XMRPay
      </label>
      <label className="flex gap-2 text-sm">
        <input type="checkbox" checked={form.paymentEscrow} onChange={event => set('paymentEscrow', event.target.checked)} /> 2-of-3 escrow
      </label>
      <button className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white">Publish listing</button>
      {error ? <p className="text-sm">{error}</p> : null}
    </form>
  )
}
