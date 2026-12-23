import type { BazaarUser } from './auth'
import { newId, nowIso, sqlAll, sqlGet, sqlRun } from './db'
import { LISTING_ID_RE, OFFER_ID_RE } from './flags'
import { BazaarError, looksLikeSeed } from './http'
import { validAmount } from './money'
import { notifyUser } from './notifications'

export type OfferStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'ordered'

export type PublicOffer = {
  id: string
  listingId: string
  listingTitle: string
  buyer: string
  seller: string
  quantity: number
  offeredXmr: string
  note: string
  status: OfferStatus
  createdAt: string
  updatedAt: string
  direction: 'incoming' | 'outgoing'
}

type OfferRow = {
  id: string
  listing_id: string
  buyer_username: string
  seller_username: string
  quantity: number | string
  offered_xmr: string
  note: string
  status: string
  created_at: string
  updated_at: string
  title: string
}

function publicOffer(row: OfferRow, viewer: string): PublicOffer {
  return {
    id: row.id,
    listingId: row.listing_id,
    listingTitle: row.title,
    buyer: row.buyer_username,
    seller: row.seller_username,
    quantity: Number(row.quantity),
    offeredXmr: row.offered_xmr,
    note: row.note,
    status: row.status as OfferStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    direction: row.seller_username === viewer ? 'incoming' : 'outgoing'
  }
}

const OFFER_SELECT = `select o.*, l.title
  from bazaar_offers o join listings l on l.id = o.listing_id`

export function parseQuantity(value: unknown, stock: number): number {
  if (value == null || value === '') return 1
  const quantity = Number(value)
  if (!Number.isInteger(quantity) || quantity < 1) throw new BazaarError('Quantity must be a whole number of at least 1.', 400)
  if (quantity > stock) throw new BazaarError('Quantity cannot exceed available stock.', 400)
  return quantity
}

export async function createOffer(user: BazaarUser, listingId: string, body: Record<string, unknown>): Promise<PublicOffer> {
  if (!LISTING_ID_RE.test(listingId)) throw new BazaarError('Listing not found.', 404)
  const listing = await sqlGet<{
    id: string
    seller_id: string
    status: string
    stock: number | string
    hidden_by_admin: unknown
    seller_username: string
    category: string
  }>(
    `select l.id, l.seller_id, l.status, l.stock, l.hidden_by_admin, l.category, u.username as seller_username
       from listings l join users u on u.id = l.seller_id where l.id = ?`,
    [listingId]
  )
  if (!listing || listing.status !== 'active') throw new BazaarError('Listing is not available.', 404)
  if (listing.seller_id === user.id) throw new BazaarError('You cannot make an offer on your own listing.', 400)
  if (listing.category === 'auctions') throw new BazaarError('Auctions use bids instead of offers.', 400)
  const stock = Math.max(0, Number(listing.stock ?? 1))
  if (stock <= 0) throw new BazaarError('This listing is out of stock.', 400)
  const quantity = parseQuantity(body.quantity, stock)
  const offered = String(body.offeredXmr ?? body.amountXmr ?? '').trim()
  if (!validAmount(offered) || offered.length > 32) throw new BazaarError('Enter a positive XMR offer.', 400)
  const note = String(body.note ?? '').trim()
  if (note.length > 500) throw new BazaarError('Offer note must be 500 characters or fewer.', 400)
  if ((note && looksLikeSeed(note)) || looksLikeSeed(offered)) throw new BazaarError('Do not paste a seed phrase or private key.', 400)

  const id = newId('ofr')
  const now = nowIso()
  await sqlRun(
    `insert into bazaar_offers (id, listing_id, buyer_username, seller_username, quantity, offered_xmr, note, status, created_at, updated_at)
     values (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    [id, listing.id, user.username, listing.seller_username, quantity, offered, note, now, now]
  )
  await notifyUser({
    username: listing.seller_username,
    type: 'offer',
    title: 'New offer',
    body: `${user.username} offered ${offered} XMR.`,
    href: '/bazaar/account'
  })
  const row = await sqlGet<OfferRow>(`${OFFER_SELECT} where o.id = ?`, [id])
  if (!row) throw new BazaarError('Could not store the offer.', 500)
  return publicOffer(row, user.username)
}

export async function listOffers(user: BazaarUser): Promise<{ incoming: PublicOffer[]; outgoing: PublicOffer[] }> {
  const rows = await sqlAll<OfferRow>(
    `${OFFER_SELECT}
      where o.buyer_username = ? or o.seller_username = ?
      order by o.updated_at desc, o.created_at desc`,
    [user.username, user.username]
  )
  const offers = rows.map(row => publicOffer(row, user.username))
  return {
    incoming: offers.filter(item => item.direction === 'incoming'),
    outgoing: offers.filter(item => item.direction === 'outgoing')
  }
}

export async function respondToOffer(user: BazaarUser, offerId: string, action: unknown): Promise<PublicOffer> {
  if (!OFFER_ID_RE.test(offerId)) throw new BazaarError('Offer not found.', 404)
  const row = await sqlGet<OfferRow>(`${OFFER_SELECT} where o.id = ?`, [offerId])
  if (!row) throw new BazaarError('Offer not found.', 404)
  const verb = String(action ?? '')
  const now = nowIso()
  if (verb === 'accept' || verb === 'decline') {
    if (row.seller_username !== user.username) throw new BazaarError('Only the seller can accept or decline this offer.', 403)
    if (row.status !== 'pending') throw new BazaarError('This offer is no longer pending.', 400)
    const status = verb === 'accept' ? 'accepted' : 'declined'
    await sqlRun('update bazaar_offers set status = ?, updated_at = ? where id = ? and status = ?', [status, now, offerId, 'pending'])
    await notifyUser({
      username: row.buyer_username,
      type: 'offer_response',
      title: verb === 'accept' ? 'Offer accepted' : 'Offer declined',
      body: `${user.username} ${verb === 'accept' ? 'accepted' : 'declined'} your offer.`,
      href: '/bazaar/account'
    })
  } else if (verb === 'withdraw') {
    if (row.buyer_username !== user.username) throw new BazaarError('Only the buyer can withdraw this offer.', 403)
    if (row.status !== 'pending' && row.status !== 'accepted') throw new BazaarError('This offer cannot be withdrawn.', 400)
    await sqlRun(`update bazaar_offers set status = 'withdrawn', updated_at = ? where id = ?`, [now, offerId])
    await notifyUser({
      username: row.seller_username,
      type: 'offer_response',
      title: 'Offer withdrawn',
      body: `${user.username} withdrew an offer.`,
      href: '/bazaar/account'
    })
  } else {
    throw new BazaarError('Choose accept, decline, or withdraw.', 400)
  }
  const updated = await sqlGet<OfferRow>(`${OFFER_SELECT} where o.id = ?`, [offerId])
  if (!updated) throw new BazaarError('Offer not found.', 404)
  return publicOffer(updated, user.username)
}

export async function claimAcceptedOffer(user: BazaarUser, offerId: string, listingId: string) {
  if (!OFFER_ID_RE.test(offerId)) throw new BazaarError('Offer not found.', 404)
  const claimed = await sqlGet<OfferRow>(
    `update bazaar_offers set status = 'ordered', updated_at = ? where id = ? and status = 'accepted' and buyer_username = ? returning *`,
    [nowIso(), offerId, user.username]
  )
  if (!claimed) throw new BazaarError('That offer cannot be used for checkout.', 400)
  if (claimed.listing_id !== listingId) {
    await sqlRun(`update bazaar_offers set status = 'accepted', updated_at = ? where id = ?`, [nowIso(), offerId])
    throw new BazaarError('That offer does not match this listing.', 400)
  }
  return claimed
}

export async function releaseClaimedOffer(offerId: string) {
  await sqlRun(`update bazaar_offers set status = 'accepted', updated_at = ? where id = ? and status = 'ordered'`, [nowIso(), offerId])
}
