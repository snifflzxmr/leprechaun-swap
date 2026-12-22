'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { bazaarGet } from './api'

export function BazaarSeller({ username }: { username: string }) {
  const [profile, setProfile] = useState<{
    username: string
    bio: string
    bonded: number
    bond_xmr: string
    completed_trades: number
    pgp_fingerprint: string | null
    pgp_public_key: string | null
    listings: Array<{ id: string; title: string; priceXmr: string }>
    reviews: Array<{ rating: number; body: string; buyer: string }>
  } | null>(null)

  useEffect(() => {
    void bazaarGet<{ profile: NonNullable<typeof profile> }>(`sellers/${username}`).then(data => setProfile(data.profile))
  }, [username])

  if (!profile) return <p>Loading seller…</p>
  return (
    <div>
      <h2 className="text-2xl font-semibold">{profile.username}</h2>
      <p className="mt-2 text-sm">{profile.bio}</p>
      <p className="text-txt-med-contrast mt-2 text-sm">
        {profile.bonded ? `Bonded · ${profile.bond_xmr} XMR` : 'Not bonded'} · {profile.completed_trades} completed trades
        {profile.pgp_fingerprint ? ` · PGP ${profile.pgp_fingerprint}` : ''}
      </p>
      {profile.pgp_public_key ? <pre className="mt-3 overflow-auto text-xs whitespace-pre-wrap">{profile.pgp_public_key}</pre> : null}
      <h3 className="mt-5 font-semibold">Listings</h3>
      <ul className="mt-2 space-y-1 text-sm">
        {profile.listings.map(listing => (
          <li key={listing.id}>
            <Link className="underline" href={`/bazaar/listing/${listing.id}`}>
              {listing.title}
            </Link>{' '}
            · {listing.priceXmr} XMR
          </li>
        ))}
      </ul>
      <h3 className="mt-5 font-semibold">Reviews</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {profile.reviews.map((review, index) => (
          <li key={index}>
            {review.rating}/5 · {review.buyer}: {review.body}
          </li>
        ))}
      </ul>
    </div>
  )
}
