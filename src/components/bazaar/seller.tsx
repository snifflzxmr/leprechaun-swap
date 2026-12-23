'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { bazaarGet, type ListingCard } from './api'
import { AdminBadge } from './admin-badge'
import { BazaarAvatar } from './avatar'
import { ListingThumb } from './listing-thumb'
import { UsdEstimate } from './usd-estimate'

type Profile = {
  username: string
  isAdmin: boolean
  bio: string
  bonded: boolean
  bondXmr: string
  completedTrades: number
  pgpFingerprint: string | null
  pgpPublicKey: string | null
  avatarUrl: string | null
  rating: string | null
  reviewCount: number
  listings: ListingCard[]
  reviews: Array<{ rating: number; body: string; buyer: string }>
}

export function BazaarSeller({ username }: { username: string }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [copied, setCopied] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    window.scrollTo(0, 0)
    setProfile(null)
    setError('')
    void bazaarGet<{ profile: Profile }>(`sellers/${username}`)
      .then(data => setProfile(data.profile))
      .catch(err => setError(err instanceof Error && err.message !== 'not found' ? err.message : 'Seller not found.'))
  }, [username])

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value)
    setCopied(label)
  }

  if (!profile) return <p>{error || 'Loading seller…'}</p>
  return (
    <div>
      <div className="flex items-center gap-3">
        <BazaarAvatar username={profile.username} avatarUrl={profile.avatarUrl} size={64} />
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-semibold">{profile.username}</h2>
          {profile.isAdmin ? <AdminBadge size="md" /> : null}
        </div>
      </div>
      <p className="mt-2 text-sm">
        <Link className="underline" href={`/bazaar/messages?to=${encodeURIComponent(profile.username)}`}>
          Message seller
        </Link>
      </p>
      <p className="mt-2 text-sm">{profile.bio || 'No bio yet.'}</p>
      <p className="text-txt-med-contrast mt-2 text-sm">
        {profile.bonded ? `Bonded · ${profile.bondXmr} XMR` : 'Not bonded'} · {profile.completedTrades} completed trades
        {profile.rating ? ` · ${profile.rating}★ (${profile.reviewCount})` : ''}
      </p>
      {profile.pgpFingerprint || profile.pgpPublicKey ? (
        <div className="mt-4 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">PGP</h3>
          {profile.pgpFingerprint ? (
            <p className="mt-2 break-all text-sm">
              Fingerprint: {profile.pgpFingerprint}{' '}
              <button className="underline" onClick={() => void copy('fingerprint', profile.pgpFingerprint || '')}>
                Copy
              </button>
            </p>
          ) : null}
          {profile.pgpPublicKey ? (
            <>
              <pre className="mt-3 overflow-auto text-xs whitespace-pre-wrap">{profile.pgpPublicKey}</pre>
              <button className="mt-2 text-sm underline" onClick={() => void copy('key', profile.pgpPublicKey || '')}>
                Copy public key
              </button>
            </>
          ) : null}
          {copied ? <p className="mt-2 text-xs">Copied {copied}.</p> : null}
        </div>
      ) : null}
      <h3 className="mt-5 font-semibold">Listings</h3>
      {profile.listings.length === 0 ? <p className="text-txt-med-contrast mt-3 text-sm">This seller has no active listings.</p> : null}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {profile.listings.map(listing => (
          <Link key={listing.id} href={`/bazaar/listing/${listing.id}`} className="overflow-hidden rounded-2xl border border-[var(--hairline)]">
            <ListingThumb image={listing.image} title={listing.title} photoCount={listing.photoCount} />
            <div className="p-3">
              <div className="font-semibold">{listing.title}</div>
              <div className="text-txt-med-contrast mt-1 text-sm">
                {listing.priceXmr} XMR
                <UsdEstimate amount={listing.priceXmr} suffix=" est." className="ml-1" />
              </div>
            </div>
          </Link>
        ))}
      </div>
      <h3 className="mt-5 font-semibold">Verified buyer reviews</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {profile.reviews.length === 0 ? <li className="text-txt-med-contrast">No reviews yet.</li> : null}
        {profile.reviews.map((review, index) => (
          <li key={index} className="rounded-xl border border-[var(--hairline)] p-3">
            {review.rating}/5 · {review.buyer}: {review.body}
          </li>
        ))}
      </ul>
    </div>
  )
}
