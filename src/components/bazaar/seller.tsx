'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { bazaarDelete, bazaarGet, bazaarPost, type ListingCard, type Me } from './api'
import { AdminBadge } from './admin-badge'
import { BazaarAvatar } from './avatar'
import { ListingThumb } from './listing-thumb'
import { ShareListingButton } from './share-listing'
import { StarRating } from './stars'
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
  avgRating?: string | null
  listings: ListingCard[]
  reviews: Array<{ rating: number; body: string; comment?: string; buyer: string }>
  recentReviews?: Array<{ rating: number; body: string; comment?: string; buyer: string }>
  followerCount?: number
  isFollowing?: boolean
  bannerUrl?: string | null
  shippingPolicy?: string
  pgpIdentityProof?: string | null
  pgpProofVerified?: boolean
  isBanned?: boolean
  isMuted?: boolean
}

export function BazaarSeller({ username }: { username: string }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [me, setMe] = useState<Me | null>(null)
  const [copied, setCopied] = useState('')
  const [error, setError] = useState('')
  const [proofOpen, setProofOpen] = useState(false)
  const [reason, setReason] = useState('')

  async function load() {
    const data = await bazaarGet<{ profile: Profile }>(`sellers/${username}`)
    setProfile(data.profile)
  }

  useEffect(() => {
    window.scrollTo(0, 0)
    setProfile(null)
    setError('')
    void bazaarGet<{ profile: Profile }>(`sellers/${username}`)
      .then(data => setProfile(data.profile))
      .catch(err => setError(err instanceof Error && err.message !== 'not found' ? err.message : 'Seller not found.'))
    void bazaarGet<Me>('me').then(setMe).catch(() => setMe({ user: null }))
  }, [username])

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value)
    setCopied(label)
  }

  if (!profile) return <p>{error || 'Loading seller…'}</p>
  const reviews = profile.recentReviews?.length ? profile.recentReviews : profile.reviews
  return (
    <div>
      {profile.bannerUrl ? (
        // Data URLs are validated as PNG/JPEG/WebP on the server.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={profile.bannerUrl} alt="" className="mb-4 h-36 w-full rounded-2xl object-cover md:h-48" />
      ) : null}
      <div className="flex items-center gap-3">
        <BazaarAvatar username={profile.username} avatarUrl={profile.avatarUrl} size={64} />
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-semibold">{profile.username}</h2>
          {profile.isAdmin ? <AdminBadge size="md" /> : null}
        </div>
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-3 text-sm">
        <Link className="underline" href={`/bazaar/messages?to=${encodeURIComponent(profile.username)}`}>
          Message seller
        </Link>
        {me?.user && me.user.username !== profile.username ? (
          <button
            className="rounded-full border border-[var(--hairline)] px-3 py-1"
            onClick={() => {
              const action = profile.isFollowing
                ? bazaarDelete<{ followerCount: number; isFollowing: boolean }>(`sellers/${profile.username}/follow`)
                : bazaarPost<{ followerCount: number; isFollowing: boolean }>(`sellers/${profile.username}/follow`)
              void action
                .then(data => setProfile(current => (current ? { ...current, ...data } : current)))
                .catch(err => setError(err instanceof Error ? err.message : 'Could not update follow'))
            }}
          >
            {profile.isFollowing ? 'Following' : 'Follow'}
          </button>
        ) : null}
        <span className="text-txt-med-contrast">{profile.followerCount ?? 0} followers</span>
      </p>
      <p className="mt-2 text-sm">{profile.bio || 'No bio yet.'}</p>
      <p className="text-txt-med-contrast mt-2 flex flex-wrap items-center gap-2 text-sm">
        <span>
          {profile.bonded ? `Bonded · ${profile.bondXmr} XMR` : 'Not bonded'} · {profile.completedTrades} completed trades
        </span>
        <StarRating rating={profile.avgRating ?? profile.rating} count={profile.reviewCount} />
      </p>
      {me?.user?.isAdmin && me.user.username !== profile.username ? (
        <div className="mt-4 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">Admin moderation</h3>
          <p className="text-txt-med-contrast mt-1 text-sm">
            {profile.isBanned ? 'Banned' : 'Not banned'} · {profile.isMuted ? 'Muted' : 'Not muted'}
          </p>
          <input
            className="mt-3 w-full rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
            placeholder="Optional ban reason"
            value={reason}
            onChange={event => setReason(event.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {(['ban', 'unban', 'mute', 'unmute'] as const).map(action => (
              <button
                key={action}
                className="rounded-xl border border-[var(--hairline)] px-3 py-1 text-sm"
                onClick={() =>
                  void bazaarPost(`admin/users/${profile.username}/moderate`, { action, reason })
                    .then(() => load())
                    .catch(err => setError(err instanceof Error ? err.message : 'Moderation failed'))
                }
              >
                {action}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {profile.shippingPolicy ? (
        <div className="mt-4 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">Shipping & Returns Policy</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm">{profile.shippingPolicy}</p>
        </div>
      ) : null}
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
      {profile.pgpIdentityProof ? (
        <div className="mt-4 rounded-2xl border border-[var(--hairline)] p-4">
          <button className="font-semibold" onClick={() => setProofOpen(value => !value)}>
            PGP Identity Proof {profile.pgpProofVerified ? '· Verified' : ''}
          </button>
          {proofOpen ? <pre className="mt-3 overflow-auto text-xs whitespace-pre-wrap">{profile.pgpIdentityProof}</pre> : null}
        </div>
      ) : null}
      <h3 className="mt-5 font-semibold">Listings</h3>
      {profile.listings.length === 0 ? <p className="text-txt-med-contrast mt-3 text-sm">This seller has no active listings.</p> : null}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {profile.listings.map(listing => (
          <article key={listing.id} className="overflow-hidden rounded-2xl border border-[var(--hairline)]">
            <Link href={`/bazaar/listing/${listing.id}`} className="block">
              <ListingThumb image={listing.image} title={listing.title} photoCount={listing.photoCount} />
              <div className="p-3">
                <div className="font-semibold">{listing.title}</div>
                <div className="text-txt-med-contrast mt-1 text-sm">
                  {listing.priceXmr} XMR
                  <UsdEstimate amount={listing.priceXmr} suffix=" est." className="ml-1" />
                </div>
              </div>
            </Link>
            <div className="flex justify-end px-3 pb-3 text-xs">
              <ShareListingButton compact id={listing.id} title={listing.title} priceXmr={listing.priceXmr} />
            </div>
          </article>
        ))}
      </div>
      <h3 className="mt-5 font-semibold">Verified buyer reviews</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {reviews.length === 0 ? <li className="text-txt-med-contrast">No reviews yet.</li> : null}
        {reviews.map((review, index) => (
          <li key={index} className="rounded-xl border border-[var(--hairline)] p-3">
            <StarRating rating={review.rating} /> · {review.buyer}: {review.comment || review.body}
          </li>
        ))}
      </ul>
      {error ? <p className="mt-3 text-sm">{error}</p> : null}
    </div>
  )
}
