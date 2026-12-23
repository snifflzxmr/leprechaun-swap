import type { BazaarUser } from './auth'
import { newId, nowIso, sqlAll, sqlGet, sqlRun } from './db'
import { ORDER_ID_RE } from './flags'
import { BazaarError, looksLikeSeed } from './http'
import { notifyUser } from './notifications'

const REVIEWABLE_STATUSES = new Set(['payment_verified', 'fulfilled', 'completed'])

export type SellerReview = {
  rating: number
  comment: string
  body: string
  buyer: string
  createdAt: string
}

export async function sellerReputation(sellerUsername: string): Promise<{
  reviewCount: number
  avgRating: string | null
  reviews: SellerReview[]
}> {
  const ratingRow = await sqlGet<{ rating: number | string | null; n: number | string }>(
    `select avg(rating) as rating, count(*) as n from (
        select rating from bazaar_reviews where seller_username = ?
        union all
        select r.rating from reviews r
          join users s on s.id = r.seller_id
         where s.username = ?
           and not exists (select 1 from bazaar_reviews br where br.order_id = r.order_id)
      ) ratings`,
    [sellerUsername, sellerUsername]
  )
  const bazaarRows = await sqlAll<{ rating: number; comment: string; created_at: string; buyer_username: string }>(
    `select rating, comment, created_at, buyer_username
       from bazaar_reviews where seller_username = ?
      order by created_at desc`,
    [sellerUsername]
  )
  const legacyRows = await sqlAll<{ rating: number; body: string; created_at: string; buyer: string }>(
    `select r.rating, r.body, r.created_at, u.username as buyer
       from reviews r
       join users u on u.id = r.buyer_id
       join users s on s.id = r.seller_id
      where s.username = ?
        and not exists (select 1 from bazaar_reviews br where br.order_id = r.order_id)
      order by r.created_at desc`,
    [sellerUsername]
  )
  const reviews: SellerReview[] = [
    ...bazaarRows.map(row => ({
      rating: Number(row.rating),
      comment: row.comment,
      body: row.comment,
      buyer: row.buyer_username,
      createdAt: row.created_at
    })),
    ...legacyRows.map(row => ({
      rating: Number(row.rating),
      comment: row.body,
      body: row.body,
      buyer: row.buyer,
      createdAt: row.created_at
    }))
  ].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  const count = Number(ratingRow?.n ?? 0)
  return {
    reviewCount: count,
    avgRating: count > 0 && ratingRow?.rating != null ? Number(ratingRow.rating).toFixed(1) : null,
    reviews
  }
}

export async function addBuyerReview(
  user: BazaarUser,
  orderId: string,
  rating: number,
  comment: string
): Promise<{ ok: true }> {
  if (!ORDER_ID_RE.test(orderId)) throw new BazaarError('Order not found.', 404)
  const order = await sqlGet<{
    buyer_id: string
    seller_id: string
    listing_id: string
    status: string
    buyer_username: string
    seller_username: string
  }>(
    `select o.buyer_id, o.seller_id, o.listing_id, o.status, b.username as buyer_username, s.username as seller_username
       from orders o
       join users b on b.id = o.buyer_id
       join users s on s.id = o.seller_id
      where o.id = ?`,
    [orderId]
  )
  if (!order) throw new BazaarError('Order not found.', 404)
  if (order.buyer_id !== user.id) throw new BazaarError('Only the buyer can review this order.', 403)
  if (!REVIEWABLE_STATUSES.has(order.status)) {
    throw new BazaarError('Reviews unlock after the order is paid, fulfilled, or completed.', 400)
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new BazaarError('Rating must be 1 to 5.', 400)
  const text = comment.trim()
  if (text.length > 500) throw new BazaarError('Review must be 500 characters or fewer.', 400)
  if (text && looksLikeSeed(text)) throw new BazaarError('Do not paste a seed phrase or private key.', 400)
  const existing =
    (await sqlGet<{ id: string }>('select id from bazaar_reviews where order_id = ?', [orderId])) ||
    (await sqlGet<{ id: string }>('select id from reviews where order_id = ?', [orderId]))
  if (existing) throw new BazaarError('This order already has a review.', 409)

  const id = newId('rev')
  const createdAt = nowIso()
  await sqlRun(
    `insert into bazaar_reviews (id, order_id, listing_id, seller_username, buyer_username, rating, comment, created_at)
     values (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, orderId, order.listing_id, order.seller_username, order.buyer_username, rating, text, createdAt]
  )
  await sqlRun('insert into reviews (id, order_id, listing_id, seller_id, buyer_id, rating, body, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)', [
    id,
    orderId,
    order.listing_id,
    order.seller_id,
    user.id,
    rating,
    text || 'Verified buyer review.',
    createdAt
  ])
  await notifyUser({
    username: order.seller_username,
    type: 'review',
    title: 'New buyer review',
    body: `${order.buyer_username} left a ${rating}-star review.`,
    href: `/bazaar/seller/${order.seller_username}`
  })
  return { ok: true }
}

export async function orderReview(orderId: string): Promise<{ rating: number; body: string; comment: string } | null> {
  const bazaar = await sqlGet<{ rating: number; comment: string }>('select rating, comment from bazaar_reviews where order_id = ?', [orderId])
  if (bazaar) return { rating: Number(bazaar.rating), body: bazaar.comment, comment: bazaar.comment }
  const legacy = await sqlGet<{ rating: number; body: string }>('select rating, body from reviews where order_id = ?', [orderId])
  return legacy ? { rating: Number(legacy.rating), body: legacy.body, comment: legacy.body } : null
}
