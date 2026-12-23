import type { BazaarUser } from './auth'
import { nowIso, sqlAll, sqlGet, sqlRun } from './db'
import { LISTING_ID_RE, USERNAME_RE } from './flags'
import { BazaarError } from './http'
import type { ListingRow } from './service'
import { listingImagesFromStored, publicAvatarImage } from './image'
import { isBazaarAdminUsername } from './auth'

export async function followStats(sellerUsername: string, viewer?: BazaarUser | null) {
  const countRow = await sqlGet<{ n: number | string }>('select count(*) as n from bazaar_follows where seller_username = ?', [sellerUsername])
  const following = viewer
    ? Boolean(
        await sqlGet('select follower_username from bazaar_follows where follower_username = ? and seller_username = ?', [
          viewer.username,
          sellerUsername
        ])
      )
    : false
  return { followerCount: Number(countRow?.n ?? 0), isFollowing: following }
}

export async function followSeller(user: BazaarUser, username: string): Promise<{ followerCount: number; isFollowing: boolean }> {
  const seller = username.trim().toLowerCase()
  if (!USERNAME_RE.test(seller)) throw new BazaarError('Seller not found.', 404)
  if (seller === user.username) throw new BazaarError('You cannot follow yourself.', 400)
  const exists = await sqlGet<{ username: string }>('select username from users where username = ?', [seller])
  if (!exists) throw new BazaarError('Seller not found.', 404)
  const already = await sqlGet('select follower_username from bazaar_follows where follower_username = ? and seller_username = ?', [
    user.username,
    seller
  ])
  if (!already) {
    await sqlRun('insert into bazaar_follows (follower_username, seller_username, created_at) values (?, ?, ?)', [
      user.username,
      seller,
      nowIso()
    ])
  }
  return followStats(seller, user)
}

export async function unfollowSeller(user: BazaarUser, username: string): Promise<{ followerCount: number; isFollowing: boolean }> {
  const seller = username.trim().toLowerCase()
  if (!USERNAME_RE.test(seller)) throw new BazaarError('Seller not found.', 404)
  await sqlRun('delete from bazaar_follows where follower_username = ? and seller_username = ?', [user.username, seller])
  return followStats(seller, user)
}

export async function saveListing(user: BazaarUser, listingId: string): Promise<{ saved: boolean }> {
  if (!LISTING_ID_RE.test(listingId)) throw new BazaarError('Listing not found.', 404)
  const listing = await sqlGet<{ id: string }>('select id from listings where id = ?', [listingId])
  if (!listing) throw new BazaarError('Listing not found.', 404)
  const already = await sqlGet('select listing_id from bazaar_watchlist where username = ? and listing_id = ?', [user.username, listingId])
  if (!already) {
    await sqlRun('insert into bazaar_watchlist (username, listing_id, created_at) values (?, ?, ?)', [user.username, listingId, nowIso()])
  }
  return { saved: true }
}

export async function unsaveListing(user: BazaarUser, listingId: string): Promise<{ saved: boolean }> {
  if (!LISTING_ID_RE.test(listingId)) throw new BazaarError('Listing not found.', 404)
  await sqlRun('delete from bazaar_watchlist where username = ? and listing_id = ?', [user.username, listingId])
  return { saved: false }
}

export async function listingSaved(username: string, listingId: string): Promise<boolean> {
  return Boolean(await sqlGet('select listing_id from bazaar_watchlist where username = ? and listing_id = ?', [username, listingId]))
}

export async function getWatchlist(user: BazaarUser) {
  const savedIds = await sqlAll<{ listing_id: string }>(
    'select listing_id from bazaar_watchlist where username = ? order by created_at desc',
    [user.username]
  )
  const listings = []
  for (const row of savedIds) {
    const listing = await sqlGet<ListingRow>(
      `select l.*, u.username as seller_name, u.bonded, u.completed_trades, u.pgp_fingerprint, u.avatar_url,
              (select avg(rating) from bazaar_reviews r where r.seller_username = u.username) as rating,
              (select count(*) from bazaar_reviews r where r.seller_username = u.username) as review_count
         from listings l join users u on u.id = l.seller_id
        where l.id = ?`,
      [row.listing_id]
    )
    if (!listing) continue
    const images = listingImagesFromStored(listing.images_json, listing.image_data)
    listings.push({
      id: listing.id,
      title: listing.title,
      summary: listing.summary,
      category: listing.category,
      priceXmr: listing.price_xmr,
      seller: listing.seller_name,
      sellerIsAdmin: isBazaarAdminUsername(listing.seller_name),
      sellerAvatarUrl: publicAvatarImage(listing.avatar_url),
      image: images[0] ?? null,
      photoCount: images.length,
      stock: Math.max(0, Number(listing.stock ?? 1)),
      status: listing.status
    })
  }
  const follows = await sqlAll<{ seller_username: string; created_at: string; avatar_url: string | null }>(
    `select f.seller_username, f.created_at, u.avatar_url
       from bazaar_follows f join users u on u.username = f.seller_username
      where f.follower_username = ?
      order by f.created_at desc`,
    [user.username]
  )
  return {
    listings,
    sellers: follows.map(row => ({
      username: row.seller_username,
      avatarUrl: publicAvatarImage(row.avatar_url),
      followedAt: row.created_at
    }))
  }
}

export async function savedListingIds(username: string): Promise<Set<string>> {
  const rows = await sqlAll<{ listing_id: string }>('select listing_id from bazaar_watchlist where username = ?', [username])
  return new Set(rows.map(row => row.listing_id))
}
