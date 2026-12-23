'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { bazaarGet, bazaarPost, type BazaarOffer, type ListingCard, type Me } from './api'
import { AdminBadge } from './admin-badge'
import { BazaarAvatar } from './avatar'
import { compressAvatarImage, compressBannerImage, listingCoverSrc } from './listing-image'
import { ListingThumb } from './listing-thumb'

type Challenge = {
  challengeId: string
  fingerprint: string
  encryptedChallenge: string
  cleartextChallenge: string
}

export function BazaarAccount() {
  const router = useRouter()
  const [me, setMe] = useState<Me | null>(null)
  const [orders, setOrders] = useState<Array<{ id: string; title: string; status: string; amount_xmr: string; listing_id?: string }>>([])
  const [error, setError] = useState('')
  const [pgp, setPgp] = useState('')
  const [proof, setProof] = useState('')
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState('')
  const [bio, setBio] = useState('')
  const [avatarDraft, setAvatarDraft] = useState<string | null>(null)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [bannerDraft, setBannerDraft] = useState<string | null>(null)
  const [shippingPolicy, setShippingPolicy] = useState('')
  const [pgpProof, setPgpProof] = useState('')
  const [offers, setOffers] = useState<{ incoming: BazaarOffer[]; outgoing: BazaarOffer[] }>({ incoming: [], outgoing: [] })
  const [savedListings, setSavedListings] = useState<ListingCard[]>([])
  const [savedSellers, setSavedSellers] = useState<Array<{ username: string }>>([])

  async function refresh() {
    const data = await bazaarGet<Me>('me')
    setMe(data)
    setBio(data.user?.bio ?? '')
    setAvatarDraft(data.user?.avatarUrl ?? null)
    if (!data.user) setError('Sign in to see orders.')
    if (data.user) {
      const profile = await bazaarGet<{ profile: { bannerUrl?: string | null; shippingPolicy?: string; pgpIdentityProof?: string | null } }>(
        `sellers/${data.user.username}`
      ).catch(() => null)
      setBannerDraft(profile?.profile.bannerUrl ?? null)
      setShippingPolicy(profile?.profile.shippingPolicy ?? '')
      setPgpProof(profile?.profile.pgpIdentityProof ?? '')
    }
  }

  useEffect(() => {
    void refresh()
    void bazaarGet<{ orders: Array<{ id: string; title: string; status: string; amount_xmr: string; listing_id?: string }> }>('orders')
      .then(data => setOrders(data.orders))
      .catch(() => undefined)
    void bazaarGet<{ incoming: BazaarOffer[]; outgoing: BazaarOffer[] }>('offers')
      .then(setOffers)
      .catch(() => undefined)
    void bazaarGet<{ listings: ListingCard[]; sellers: Array<{ username: string }> }>('watchlist')
      .then(data => {
        setSavedListings(data.listings)
        setSavedSellers(data.sellers)
      })
      .catch(() => undefined)
  }, [])

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value)
    setCopied(label)
  }

  function downloadKey() {
    const key = me?.user?.pgpPublicKey
    if (!key) return
    const blob = new Blob([key], { type: 'application/pgp-keys' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${me?.user?.username ?? 'bazaar'}-public.asc`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function startLink() {
    setNote('')
    try {
      const issued = await bazaarPost<Challenge>('auth/pgp/start', { purpose: 'link', pgpPublicKey: pgp })
      setChallenge(issued)
      setProof('')
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not start PGP verification')
    }
  }

  async function finishLink() {
    if (!challenge) return
    setNote('')
    try {
      await bazaarPost('auth/pgp/finish', { purpose: 'link', challengeId: challenge.challengeId, proof })
      setChallenge(null)
      setPgp('')
      setProof('')
      setNote('PGP key verified.')
      await refresh()
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'PGP verification failed')
    }
  }

  return (
    <div>
      <h2 className="text-xl font-semibold">Account</h2>
      {me?.user ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span>{me.user.username}</span>
            {me.user.isAdmin ? <AdminBadge size="sm" /> : null}
            <span>
              · {me.user.completedTrades} completed trades
              {me.user.bonded ? ' · Bonded' : ''}
            </span>
          </p>
          <Link
            className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white"
            href={`/bazaar/seller/${encodeURIComponent(me.user.username)}`}
          >
            View Profile
          </Link>
        </div>
      ) : (
        <p className="mt-2 text-sm">
          <Link className="underline" href="/bazaar/login">
            Sign in
          </Link>
        </p>
      )}
      {error ? <p className="mt-2 text-sm">{error}</p> : null}
      {me?.user ? (
        <div className="mt-5 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">Profile picture</h3>
          <p className="text-txt-med-contrast mt-2 text-sm">PNG, JPEG, or WebP. The photo is cropped square and resized in this browser before upload.</p>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <BazaarAvatar username={me.user.username} avatarUrl={avatarDraft} size={72} />
            <div className="grid gap-2">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={event => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  void compressAvatarImage(file)
                    .then(image => {
                      setAvatarDraft(image)
                      setError('')
                    })
                    .catch(err => setError(err instanceof Error ? err.message : 'Could not use that photo'))
                }}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white"
                  onClick={() =>
                    void bazaarPost<{ avatarUrl: string | null }>('account/avatar', { avatarUrl: avatarDraft })
                      .then(async () => {
                        setNote('Profile picture saved.')
                        await refresh()
                      })
                      .catch(err => setError(err instanceof Error ? err.message : 'Could not save profile picture'))
                  }
                >
                  Save picture
                </button>
                <button
                  className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
                  onClick={() =>
                    void bazaarPost<{ avatarUrl: string | null }>('account/avatar', { avatarUrl: null })
                      .then(async () => {
                        setAvatarDraft(null)
                        setNote('Profile picture removed.')
                        await refresh()
                      })
                      .catch(err => setError(err instanceof Error ? err.message : 'Could not remove profile picture'))
                  }
                >
                  Remove
                </button>
              </div>
              {note ? <p className="text-sm">{note}</p> : null}
            </div>
          </div>
        </div>
      ) : null}
      {me?.user ? (
        <div className="mt-5 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">Shop banner</h3>
          <p className="text-txt-med-contrast mt-2 text-sm">PNG, JPEG, or WebP. Same image checks as the profile picture.</p>
          {bannerDraft ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={bannerDraft} alt="" className="mt-3 h-28 w-full rounded-xl object-cover" />
          ) : null}
          <input
            className="mt-3"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              void compressBannerImage(file)
                .then(image => {
                  setBannerDraft(image)
                  setError('')
                })
                .catch(err => setError(err instanceof Error ? err.message : 'Could not use that photo'))
            }}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white"
              onClick={() =>
                void bazaarPost<{ bannerUrl: string | null }>('account/banner', { bannerUrl: bannerDraft })
                  .then(() => setNote('Shop banner saved.'))
                  .catch(err => setError(err instanceof Error ? err.message : 'Could not save banner'))
              }
            >
              Save banner
            </button>
            <button
              className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
              onClick={() =>
                void bazaarPost<{ bannerUrl: string | null }>('account/banner', { bannerUrl: null })
                  .then(() => {
                    setBannerDraft(null)
                    setNote('Shop banner removed.')
                  })
                  .catch(err => setError(err instanceof Error ? err.message : 'Could not remove banner'))
              }
            >
              Remove banner
            </button>
          </div>
        </div>
      ) : null}
      {me?.user ? (
        <div className="mt-5 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">Shipping & Returns Policy</h3>
          <textarea
            className="mt-3 min-h-24 w-full rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
            maxLength={1000}
            value={shippingPolicy}
            onChange={event => setShippingPolicy(event.target.value)}
            placeholder="Shipping times, regions, and returns. Never paste a seed phrase."
          />
          <h3 className="mt-4 font-semibold">PGP Identity Proof</h3>
          <textarea
            className="mt-3 min-h-28 w-full rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 font-mono text-xs"
            maxLength={4096}
            value={pgpProof}
            onChange={event => setPgpProof(event.target.value)}
            placeholder="-----BEGIN PGP SIGNED MESSAGE-----"
          />
          <button
            className="mt-2 rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
            onClick={() =>
              void bazaarPost<{ pgpProofVerified: boolean }>('account/profile', { shippingPolicy, pgpIdentityProof: pgpProof })
                .then(data => setNote(data.pgpProofVerified ? 'Shop profile saved. PGP proof verified.' : 'Shop profile saved.'))
                .catch(err => setError(err instanceof Error ? err.message : 'Could not save shop profile'))
            }
          >
            Save shop profile
          </button>
        </div>
      ) : null}
      {me?.user ? (
        <div id="saved" className="mt-5 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">Saved / Watchlist</h3>
          {savedListings.length === 0 && savedSellers.length === 0 ? (
            <p className="text-txt-med-contrast mt-2 text-sm">No saved listings or sellers yet.</p>
          ) : null}
          <ul className="mt-2 space-y-2 text-sm">
            {savedListings.map(listing => (
              <li key={listing.id} className="flex items-center gap-3">
                <Link href={`/bazaar/listing/${listing.id}`} className="shrink-0">
                  <ListingThumb compact image={listing.image} title={listing.title} photoCount={listing.photoCount} />
                </Link>
                <Link className="underline" href={`/bazaar/listing/${listing.id}`}>
                  {listing.title}
                </Link>
              </li>
            ))}
            {savedSellers.map(seller => (
              <li key={seller.username}>
                <Link className="underline" href={`/bazaar/seller/${seller.username}`}>
                  {seller.username}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {me?.user ? (
        <div className="mt-5 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">Offers</h3>
          <p className="text-txt-med-contrast mt-2 text-sm">Incoming offers on your listings and offers you sent.</p>
          <ul className="mt-3 space-y-3 text-sm">
            {[...offers.incoming, ...offers.outgoing].map(offer => (
              <li key={offer.id} className="rounded-xl border border-[var(--hairline)] p-3">
                <div className="flex items-start gap-3">
                  <Link href={`/bazaar/listing/${offer.listingId}`} className="shrink-0">
                    <ListingThumb compact image={listingCoverSrc(offer.listingId)} title={offer.listingTitle} />
                  </Link>
                  <p>
                    {offer.listingTitle} · {offer.offeredXmr} XMR · qty {offer.quantity} · {offer.status}
                  </p>
                </div>
                <p className="text-txt-med-contrast text-xs">
                  {offer.buyer} → {offer.seller}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {offer.direction === 'incoming' && offer.status === 'pending' ? (
                    <>
                      <button
                        className="underline"
                        onClick={() =>
                          void bazaarPost(`offers/${offer.id}/respond`, { action: 'accept' }).then(() =>
                            bazaarGet<{ incoming: BazaarOffer[]; outgoing: BazaarOffer[] }>('offers').then(setOffers)
                          )
                        }
                      >
                        Accept
                      </button>
                      <button
                        className="underline"
                        onClick={() =>
                          void bazaarPost(`offers/${offer.id}/respond`, { action: 'decline' }).then(() =>
                            bazaarGet<{ incoming: BazaarOffer[]; outgoing: BazaarOffer[] }>('offers').then(setOffers)
                          )
                        }
                      >
                        Decline
                      </button>
                    </>
                  ) : null}
                  {offer.direction === 'outgoing' && (offer.status === 'pending' || offer.status === 'accepted') ? (
                    <button
                      className="underline"
                      onClick={() =>
                        void bazaarPost(`offers/${offer.id}/respond`, { action: 'withdraw' }).then(() =>
                          bazaarGet<{ incoming: BazaarOffer[]; outgoing: BazaarOffer[] }>('offers').then(setOffers)
                        )
                      }
                    >
                      Withdraw
                    </button>
                  ) : null}
                  {offer.direction === 'outgoing' && offer.status === 'accepted' ? (
                    <button
                      className="underline"
                      onClick={() =>
                        void bazaarPost<{ id: string }>('orders', {
                          listingId: offer.listingId,
                          offerId: offer.id,
                          paymentMode: 'direct'
                        })
                          .then(data => router.push(`/bazaar/orders/${data.id}`))
                          .catch(err => setError(err instanceof Error ? err.message : 'Could not convert offer'))
                      }
                    >
                      Checkout offer
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {me?.user ? (
        <div className="mt-5 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">Seller bio</h3>
          <textarea
            className="mt-3 min-h-24 w-full rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
            maxLength={400}
            value={bio}
            onChange={event => setBio(event.target.value)}
            placeholder="Short public bio. Never paste a seed phrase."
          />
          <p className="text-txt-med-contrast mt-1 text-xs">{bio.length}/400</p>
          <button
            className="mt-2 rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
            onClick={() =>
              void bazaarPost<{ bio: string }>('account/bio', { bio })
                .then(data => {
                  setBio(data.bio)
                  setNote('Bio saved.')
                  setError('')
                })
                .catch(err => setError(err instanceof Error ? err.message : 'Could not save bio'))
            }
          >
            Save bio
          </button>
        </div>
      ) : null}
      {me?.user ? (
        <div className="mt-5 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">Password</h3>
          {me.user.passwordEnabled ? (
            <p className="text-txt-med-contrast mt-2 text-sm">Change the password for this account. Current password is required.</p>
          ) : (
            <p className="text-txt-med-contrast mt-2 text-sm">This account is PGP-only. Set a password while signed in if you also want password login.</p>
          )}
          <div className="mt-3 grid gap-2">
            {me.user.passwordEnabled ? (
              <input
                className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
                type="password"
                autoComplete="current-password"
                placeholder="Current password"
                value={currentPassword}
                onChange={event => setCurrentPassword(event.target.value)}
              />
            ) : null}
            <input
              className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
              type="password"
              autoComplete="new-password"
              placeholder="New password"
              value={newPassword}
              onChange={event => setNewPassword(event.target.value)}
            />
            <button
              className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
              onClick={() =>
                void bazaarPost('account/password', { currentPassword, newPassword })
                  .then(() => {
                    setCurrentPassword('')
                    setNewPassword('')
                    setNote(me.user?.passwordEnabled ? 'Password changed.' : 'Password set.')
                    setError('')
                    return refresh()
                  })
                  .catch(err => setError(err instanceof Error ? err.message : 'Could not update password'))
              }
            >
              {me.user.passwordEnabled ? 'Change password' : 'Set password'}
            </button>
          </div>
        </div>
      ) : null}
      {me?.user ? (
        <div className="mt-5 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">Sessions</h3>
          <p className="text-txt-med-contrast mt-2 text-sm">Sign out every browser session for this account.</p>
          <button
            className="mt-3 rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
            onClick={() =>
              void bazaarPost('auth/logout-all')
                .then(() => {
                  router.push('/bazaar/login')
                  router.refresh()
                })
                .catch(err => setError(err instanceof Error ? err.message : 'Could not sign out sessions'))
            }
          >
            Sign out all sessions
          </button>
        </div>
      ) : null}
      {me?.user ? (
        <div className="mt-5 rounded-2xl border border-[var(--hairline)] p-4">
          <h3 className="font-semibold">PGP key</h3>
          <p className="text-txt-med-contrast mt-2 text-sm">Link a verified public key to sign in with PGP and receive encrypted messages. Private keys never leave your device.</p>
          {me.user.pgpFingerprint ? (
            <div className="mt-3 text-sm">
              <p className="break-all">Verified fingerprint: {me.user.pgpFingerprint}</p>
              <div className="mt-2 flex flex-wrap gap-3">
                <button className="underline" onClick={() => void copy('fingerprint', me.user?.pgpFingerprint || '')}>
                  Copy fingerprint
                </button>
                {me.user.pgpPublicKey ? (
                  <>
                    <button className="underline" onClick={() => void copy('public key', me.user?.pgpPublicKey || '')}>
                      Copy public key
                    </button>
                    <button className="underline" onClick={downloadKey}>
                      Download public key
                    </button>
                  </>
                ) : null}
              </div>
              {me.user.pgpPublicKey ? <pre className="mt-3 overflow-auto text-xs whitespace-pre-wrap">{me.user.pgpPublicKey}</pre> : null}
            </div>
          ) : (
            <p className="mt-3 text-sm">No verified PGP key yet.</p>
          )}
          {!challenge ? (
            <div className="mt-4 grid gap-2">
              <label className="grid gap-1 text-sm">
                {me.user.pgpFingerprint ? 'Replace with a new armored public key' : 'Armored PGP public key'}
                <textarea className="min-h-36 rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 font-mono text-xs" value={pgp} onChange={event => setPgp(event.target.value)} />
              </label>
              {me.user.pgpFingerprint ? (
                <p className="text-sm">Replacing this key means previously encrypted DMs to the old key cannot be decrypted with the new key.</p>
              ) : null}
              <button className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm" onClick={() => void startLink()}>
                Verify PGP key
              </button>
            </div>
          ) : (
            <div className="mt-4 grid gap-3 text-sm">
              <p>Prove ownership of {challenge.fingerprint}. Decrypt the code with <code>gpg -d</code> or clearsign the challenge with <code>gpg --clearsign</code>.</p>
              <pre className="max-w-full overflow-auto break-all rounded-xl border border-[var(--hairline)] p-3 text-xs whitespace-pre-wrap">{challenge.encryptedChallenge}</pre>
              <button className="text-left underline" onClick={() => void copy('encrypted challenge', challenge.encryptedChallenge)}>
                Copy encrypted challenge
              </button>
              <pre className="max-w-full overflow-auto break-all rounded-xl border border-[var(--hairline)] p-3 text-xs whitespace-pre-wrap">{challenge.cleartextChallenge}</pre>
              <button className="text-left underline" onClick={() => void copy('cleartext challenge', challenge.cleartextChallenge)}>
                Copy cleartext challenge
              </button>
              <textarea className="min-h-28 rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 font-mono text-xs" placeholder="Decrypted code or signed challenge" value={proof} onChange={event => setProof(event.target.value)} />
              <button className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white" onClick={() => void finishLink()}>
                Confirm PGP key
              </button>
              <button className="text-sm underline" onClick={() => setChallenge(null)}>
                Cancel
              </button>
            </div>
          )}
          {copied ? <p className="mt-2 text-xs">Copied {copied}.</p> : null}
          {note ? <p className="mt-2 text-sm">{note}</p> : null}
        </div>
      ) : null}
      {me?.user && orders.length === 0 ? <p className="text-txt-med-contrast mt-4 text-sm">No orders yet. Browse listings to start a trade.</p> : null}
      <ul className="mt-4 space-y-2">
        {orders.map(order => (
          <li key={order.id} className="flex items-center gap-3">
            <Link href={`/bazaar/orders/${order.id}`} className="shrink-0">
              <ListingThumb compact image={listingCoverSrc(order.listing_id)} title={order.title} />
            </Link>
            <span>
              <Link className="underline" href={`/bazaar/orders/${order.id}`}>
                {order.title}
              </Link>{' '}
              · {order.amount_xmr} XMR · {order.status.replaceAll('_', ' ')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
