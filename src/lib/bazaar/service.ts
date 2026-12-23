import { randomBytes } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { isValidMoneroAddress } from '@/lib/monero-address'
import { bazaarStore, newId, nowIso, sqlAll, sqlGet, sqlRun } from './db'
import { compareXmr, multiplyXmr, validAmount } from './money'
import { addressAccepted, makeOrderAmount, paymentBundle, twelveDecimal, verifyOnChain } from './xmrpay'
import { isBazaarAdminUsername, type BazaarUser } from './auth'
import { BazaarError, looksLikeSeed } from './http'
import { isCategorySlug, resolveListingCategory } from './categories'
import { listingImagesFromStored, parseListingImages, publicAvatarImage, serializeListingImages } from './image'
import { validateCiphertext } from './pgp'
import { asFlag } from './flags'
import { assertNotBanned } from './moderation'
import { notifyUser } from './notifications'
import { addBuyerReview, orderReview, sellerReputation } from './reviews'
import { claimAcceptedOffer, parseQuantity, releaseClaimedOffer } from './offers'
import { followStats, listingSaved } from './watchlist'
import { shopPublicFields } from './shop'

export const UNPAID_ORDER_TTL_MS = 24 * 60 * 60 * 1000
const PAID_ORDER_STATUSES = new Set(['payment_verified', 'fulfilled', 'completed', 'disputed'])
const CLOSED_UNPAID_STATUSES = new Set(['cancelled', 'expired'])

export type ListingRow = {
  id: string
  seller_id: string
  title: string
  summary: string
  description: string
  category: string
  delivery_type: string
  price_xmr: string
  payment_direct: number
  payment_escrow: number
  xmr_address: string
  status: string
  auction_ends_at: string | null
  digital_content: string | null
  ships_from: string | null
  image_data: string | null
  images_json: string | null
  stock: number | string | null
  hidden_by_admin?: number | boolean | string | null
  created_at: string
  seller_name: string
  bonded: number
  completed_trades: number
  pgp_fingerprint: string | null
  avatar_url: string | null
  rating: number | string | null
  review_count: number | string
}

const LISTING_SELECT = `
  select l.*, u.username as seller_name, u.bonded, u.completed_trades, u.pgp_fingerprint, u.avatar_url,
         (select avg(rating) from (
            select rating from bazaar_reviews br where br.seller_username = u.username
            union all
            select r.rating from reviews r
             where r.seller_id = l.seller_id
               and not exists (select 1 from bazaar_reviews bx where bx.order_id = r.order_id)
          ) seller_ratings) as rating,
         (select count(*) from (
            select id from bazaar_reviews br where br.seller_username = u.username
            union all
            select r.id from reviews r
             where r.seller_id = l.seller_id
               and not exists (select 1 from bazaar_reviews bx where bx.order_id = r.order_id)
          ) seller_review_ids) as review_count
    from listings l join users u on u.id = l.seller_id
`

async function publicHiddenClause() {
  const store = await bazaarStore()
  return store.kind === 'postgres' ? 'l.hidden_by_admin is not true' : 'coalesce(l.hidden_by_admin, 0) = 0'
}

export async function searchListings(query: {
  q?: string
  category?: string
  sort?: string
  pay?: string
  escrow?: string
  bonded?: string
  pgp?: string
  region?: string
  minXmr?: string
  maxXmr?: string
  paymentMode?: string
}) {
  const where = ["l.status = 'active'", await publicHiddenClause()]
  const params: Array<string> = []
  const q = (query.q ?? '').trim().slice(0, 80).replaceAll('%', '').replaceAll('_', '')
  if (q) {
    where.push(
      '(lower(l.title) like lower(?) or lower(l.summary) like lower(?) or lower(l.description) like lower(?) or lower(u.username) like lower(?) or lower(l.category) like lower(?) or lower(coalesce(l.ships_from, \'\')) like lower(?))'
    )
    const like = `%${q}%`
    params.push(like, like, like, like, like, like)
  }
  if (query.category && isCategorySlug(query.category)) {
    where.push('l.category = ?')
    params.push(query.category)
  }
  const region = (query.region ?? '').trim().slice(0, 80).replaceAll('%', '').replaceAll('_', '')
  if (region) {
    where.push('lower(coalesce(l.ships_from, \'\')) like lower(?)')
    params.push(`%${region}%`)
  }
  const minXmr = (query.minXmr ?? '').trim()
  if (minXmr && validAmount(minXmr)) {
    where.push('cast(l.price_xmr as real) >= cast(? as real)')
    params.push(minXmr)
  }
  const maxXmr = (query.maxXmr ?? '').trim()
  if (maxXmr && validAmount(maxXmr)) {
    where.push('cast(l.price_xmr as real) <= cast(? as real)')
    params.push(maxXmr)
  }
  const paymentMode = (query.paymentMode ?? '').trim()
  if (paymentMode === 'direct' || query.pay === 'direct') where.push('l.payment_direct = 1')
  if (paymentMode === 'escrow' || query.pay === 'escrow' || query.escrow === '1') where.push('l.payment_escrow = 1')
  if (query.pay === 'bonded' || query.bonded === '1') where.push('u.bonded = 1')
  if (query.pgp === '1') where.push("u.pgp_fingerprint is not null and u.pgp_fingerprint <> ''")

  let order = 'l.created_at desc'
  if (query.sort === 'price_asc') order = 'cast(l.price_xmr as real) asc'
  if (query.sort === 'price_desc') order = 'cast(l.price_xmr as real) desc'
  if (query.sort === 'rating') order = 'rating desc, l.created_at desc'
  if (query.sort === 'trusted' || query.sort === 'trades') order = 'u.completed_trades desc, rating desc, l.created_at desc'

  const rows = await sqlAll<ListingRow>(`${LISTING_SELECT} where ${where.join(' and ')} order by ${order}`, params)
  return rows.map(publicListing)
}

export async function getListing(id: string, viewer?: BazaarUser | null) {
  if (!/^lst_[a-z0-9]+$/.test(id)) return null
  const row = await sqlGet<ListingRow>(`${LISTING_SELECT} where l.id = ?`, [id])
  if (!row) return null
  const hidden = asFlag(row.hidden_by_admin)
  const admin = viewer ? isBazaarAdminUsername(viewer.username) : false
  if (hidden && row.seller_id !== viewer?.id && !admin) return null
  if (row.status !== 'active' && row.seller_id !== viewer?.id && !admin) return null
  const bids = await sqlAll<{ amount_xmr: string; created_at: string; username: string }>(
    `select b.amount_xmr, b.created_at, u.username
       from bids b join users u on u.id = b.bidder_id
      where b.listing_id = ? order by cast(b.amount_xmr as real) desc, b.created_at asc`,
    [id]
  )
  const listing = publicListing(row)
  return {
    ...listing,
    images: listingImagesFromStored(row.images_json, row.image_data),
    description: row.description,
    bids,
    auctionEndsAt: row.auction_ends_at,
    shipsFrom: row.ships_from,
    status: row.status,
    paymentDirect: Boolean(row.payment_direct),
    digitalContent: row.seller_id === viewer?.id ? row.digital_content : null,
    xmrAddress: row.seller_id === viewer?.id ? row.xmr_address : undefined,
    hiddenByAdmin: hidden,
    saved: viewer ? await listingSaved(viewer.username, row.id) : false
  }
}

function publicListing(row: ListingRow) {
  const images = listingImagesFromStored(row.images_json, row.image_data)
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    category: row.category,
    deliveryType: row.delivery_type,
    priceXmr: row.price_xmr,
    paymentDirect: Boolean(row.payment_direct),
    paymentEscrow: Boolean(row.payment_escrow),
    seller: row.seller_name,
    sellerIsAdmin: isBazaarAdminUsername(row.seller_name),
    bonded: Boolean(row.bonded),
    completedTrades: Number(row.completed_trades),
    pgpVerified: Boolean(row.pgp_fingerprint),
    sellerAvatarUrl: publicAvatarImage(row.avatar_url),
    escrowEnabled: Boolean(row.payment_escrow),
    rating: row.rating ? Number(row.rating).toFixed(1) : null,
    reviewCount: Number(row.review_count),
    sellerAvgRating: row.rating ? Number(row.rating).toFixed(1) : null,
    sellerReviewCount: Number(row.review_count),
    createdAt: row.created_at,
    auction: row.category === 'auctions',
    image: images[0] ?? null,
    photoCount: images.length,
    stock: Math.max(0, Number(row.stock ?? 1)),
    hiddenByAdmin: asFlag(row.hidden_by_admin)
  }
}

function parseStock(value: unknown): number {
  if (value == null || value === '') return 1
  const stock = Number(value)
  if (!Number.isInteger(stock) || stock < 0 || stock > 9999) throw new Error('Stock must be a whole number from 0 to 9999.')
  return stock
}

export async function createListing(user: BazaarUser, body: Record<string, unknown>) {
  await assertNotBanned(user, 'create listings')
  const title = String(body.title ?? '').trim()
  const summary = String(body.summary ?? '').trim()
  const description = String(body.description ?? '').trim()
  const delivery = String(body.deliveryType ?? '')
  const price = String(body.priceXmr ?? '').trim()
  const address = String(body.xmrAddress ?? user.xmr_address ?? '').trim()
  const deliveries = ['physical', 'digital_instant', 'service', 'local']
  if (title.length < 3 || title.length > 80) throw new Error('Title must be 3 to 80 characters.')
  if (summary.length < 8 || summary.length > 200) throw new Error('Summary must be 8 to 200 characters.')
  if (description.length < 20 || description.length > 8000) throw new Error('Description must be 20 to 8000 characters.')
  const category = await resolveListingCategory(user.id, body)
  if (!deliveries.includes(delivery)) throw new Error('Choose a category and delivery type.')
  if (!validAmount(price) || price.length > 32) throw new Error('Price must be a positive XMR amount with up to 12 decimals.')
  if (!isValidMoneroAddress(address) || !(await addressAccepted(address))) {
    throw new Error('Enter a valid mainnet Monero address you control.')
  }
  const digital = delivery === 'digital_instant' ? String(body.digitalContent ?? '') : ''
  if (digital.length > 20_000) throw new Error('Digital delivery text is too long.')
  const shipsFrom = String(body.shipsFrom ?? '').trim()
  if (shipsFrom.length > 80) throw new Error('Ships-from text is too long.')
  const auctionEndsAt = category === 'auctions' ? String(body.auctionEndsAt || '') : ''
  if (category === 'auctions' && (!auctionEndsAt || Number.isNaN(Date.parse(auctionEndsAt)))) {
    throw new Error('Auction end time is required.')
  }
  const photos = serializeListingImages(parseListingImages(body))
  const stock = parseStock(body.stock)
  const id = newId('lst')
  await sqlRun(
    `insert into listings (id, seller_id, title, summary, description, category, delivery_type, price_xmr, payment_direct, payment_escrow, xmr_address, status, auction_ends_at, digital_content, ships_from, image_data, images_json, stock, created_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      user.id,
      title,
      summary,
      description,
      category,
      delivery,
      price,
      body.paymentDirect === false ? 0 : 1,
      body.paymentEscrow ? 1 : 0,
      address,
      auctionEndsAt || null,
      digital || null,
      shipsFrom || null,
      photos.cover,
      photos.imagesJson,
      stock,
      nowIso()
    ]
  )
  if (!user.xmr_address) {
    await sqlRun('update users set xmr_address = ? where id = ?', [address, user.id])
  }
  return id
}

export async function placeBid(user: BazaarUser, listingId: string, amount: string) {
  if (!/^lst_[a-z0-9]+$/.test(listingId)) throw new Error('This listing is not an auction.')
  const listing = await sqlGet<ListingRow>('select * from listings where id = ?', [listingId])
  if (!listing || listing.category !== 'auctions' || listing.status !== 'active') throw new Error('This listing is not an auction.')
  if (listing.seller_id === user.id) throw new Error('You cannot bid on your own auction.')
  if (!listing.auction_ends_at || Date.parse(listing.auction_ends_at) <= Date.now()) throw new Error('This auction has ended.')
  if (!validAmount(amount) || amount.length > 32) throw new Error('Enter a valid bid.')
  const high = await sqlGet<{ amount_xmr: string }>('select amount_xmr from bids where listing_id = ? order by cast(amount_xmr as real) desc limit 1', [listingId])
  const floor = high?.amount_xmr ?? listing.price_xmr
  if (compareXmr(amount, floor) <= 0) throw new Error(`Bid must be above ${floor} XMR.`)
  await sqlRun('insert into bids (id, listing_id, bidder_id, amount_xmr, created_at) values (?, ?, ?, ?, ?)', [newId('bid'), listingId, user.id, amount, nowIso()])
}

export async function expireStaleOrders() {
  const cutoff = new Date(Date.now() - UNPAID_ORDER_TTL_MS).toISOString()
  await sqlRun(`update orders set status = 'expired' where status = 'pending_payment' and created_at < ?`, [cutoff])
}

async function pendingOrderQuantity(listingId: string): Promise<number> {
  const row = await sqlGet<{ n: number | string }>(
    `select coalesce(sum(quantity), 0) as n from orders where listing_id = ? and status = 'pending_payment'`,
    [listingId]
  )
  return Number(row?.n ?? 0)
}

export async function createOrder(user: BazaarUser, body: Record<string, unknown>) {
  await expireStaleOrders()
  await assertNotBanned(user, 'place orders')
  const listingId = String(body.listingId ?? '')
  if (!/^lst_[a-z0-9]+$/.test(listingId)) throw new Error('Listing is not available.')
  const listing = await sqlGet<ListingRow & { seller_id: string; hidden_by_admin?: unknown }>(
    'select * from listings where id = ?',
    [listingId]
  )
  if (!listing || listing.status !== 'active' || asFlag(listing.hidden_by_admin)) throw new Error('Listing is not available.')
  if (listing.seller_id === user.id) throw new Error('You cannot buy your own listing.')
  const stock = Number(listing.stock ?? 1)
  if (stock <= 0) throw new Error('This listing is out of stock.')
  const offerId = String(body.offerId ?? '').trim()
  let claimedOffer: Awaited<ReturnType<typeof claimAcceptedOffer>> | null = null
  if (offerId) claimedOffer = await claimAcceptedOffer(user, offerId, listing.id)
  try {
    const quantity = claimedOffer ? Number(claimedOffer.quantity) : parseQuantity(body.quantity, stock)
    if ((await pendingOrderQuantity(listing.id)) + quantity > stock) throw new Error('This listing is out of stock.')
    const mode = body.paymentMode === 'escrow' ? 'escrow' : 'direct'
    if (mode === 'direct' && !listing.payment_direct) throw new Error('This listing does not accept direct payment.')
    if (mode === 'escrow' && !listing.payment_escrow) throw new Error('This listing does not offer escrow.')
    let mediatorId: string | null = null
    if (mode === 'escrow') {
      mediatorId = String(body.mediatorId ?? '')
      if (!/^med_[a-z0-9]+$/.test(mediatorId)) throw new Error('Choose a mediator.')
      const mediator = await sqlGet<{ id: string; user_id: string }>('select id, user_id from mediators where id = ? and active = 1', [mediatorId])
      if (!mediator) throw new Error('Choose a mediator.')
      if (mediator.user_id === user.id || mediator.user_id === listing.seller_id) {
        throw new BazaarError('Choose a mediator who is not the buyer or the seller.', 400)
      }
    }

    let price = claimedOffer ? claimedOffer.offered_xmr : multiplyXmr(listing.price_xmr, quantity)
    if (listing.category === 'auctions') {
      if (claimedOffer) throw new Error('Auctions cannot be checked out from an offer.')
      if (!listing.auction_ends_at || Date.parse(listing.auction_ends_at) > Date.now()) throw new Error('Checkout opens when the auction ends.')
      const high = await sqlGet<{ bidder_id: string; amount_xmr: string }>(
        'select bidder_id, amount_xmr from bids where listing_id = ? order by cast(amount_xmr as real) desc limit 1',
        [listing.id]
      )
      if (!high || high.bidder_id !== user.id) throw new Error('Only the winning bidder can check out.')
      price = high.amount_xmr
    }

    const amount = makeOrderAmount(price)
    const payAddress = listing.xmr_address
    // Watch-mode agents confirm payment by posting a signed webhook.
    // The marketplace never fetches a seller-supplied agent URL.

    const id = newId('ord')
    await sqlRun(
      `insert into orders (id, listing_id, buyer_id, seller_id, mediator_id, payment_mode, status, amount_xmr, pay_address, quantity, created_at)
       values (?, ?, ?, ?, ?, ?, 'pending_payment', ?, ?, ?, ?)`,
      [id, listing.id, user.id, listing.seller_id, mediatorId, mode, amount, payAddress, quantity, nowIso()]
    )
    if (mode === 'escrow') {
      await sqlRun('insert into escrow (order_id, stage, updated_at) values (?, ?, ?)', [id, 'preparation', nowIso()])
    }
    const seller = await sqlGet<{ username: string }>('select username from users where id = ?', [listing.seller_id])
    if (seller) {
      await notifyUser({
        username: seller.username,
        type: 'order',
        title: 'New order',
        body: `${user.username} placed an order.`,
        href: `/bazaar/orders/${id}`
      })
    }
    return id
  } catch (error) {
    if (claimedOffer) await releaseClaimedOffer(claimedOffer.id)
    throw error
  }
}

function isPrivateAddress(address: string): boolean {
  const value = address.toLowerCase()
  if (value === '::1' || value === '0.0.0.0') return true
  if (value.startsWith('fe80:') || value.startsWith('fc') || value.startsWith('fd')) return true
  const mapped = value.startsWith('::ffff:') ? value.slice(7) : value
  if (!isIP(mapped)) return false
  const parts = mapped.split('.').map(Number)
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part))) return false
  const [a, b] = parts
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
}

export async function assertAgentUrl(raw: string): Promise<URL> {
  if (raw.length > 300) throw new Error('Agent URL is too long.')
  const url = new URL(raw)
  if (url.username || url.password) throw new Error('Agent URL must not include credentials.')
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  const local = host === 'localhost' || host === '127.0.0.1' || host === '::1'
  if (process.env.NODE_ENV === 'production') {
    if (url.protocol !== 'https:') throw new Error('Agent URL must be https.')
    if (local) throw new Error('That agent host is not allowed.')
  } else if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error('Agent URL must be https, or http on localhost during local development.')
  }
  if (host === 'metadata.google.internal' || host.endsWith('.internal') || host.endsWith('.local') || host.endsWith('.localhost')) {
    throw new Error('That agent host is not allowed.')
  }
  if (isIP(host) && isPrivateAddress(host) && !(local && process.env.NODE_ENV !== 'production')) {
    throw new Error('That agent host is not allowed.')
  }
  if (!local) {
    const records = await lookup(host, { all: true })
    if (records.length === 0 || records.some(record => isPrivateAddress(record.address))) {
      throw new Error('That agent host is not allowed.')
    }
  }
  return url
}

export async function getOrder(user: BazaarUser, orderId: string) {
  await expireStaleOrders()
  if (!/^ord_[a-z0-9]+$/.test(orderId)) return null
  const order = await sqlGet<Record<string, string | number | null>>('select * from orders where id = ?', [orderId])
  if (!order) return null
  const mediator = order.mediator_id ? await sqlGet<{ user_id: string }>('select user_id from mediators where id = ?', [String(order.mediator_id)]) : undefined
  const allowed = order.buyer_id === user.id || order.seller_id === user.id || mediator?.user_id === user.id
  if (!allowed) throw new BazaarError('You cannot view this order.', 403)
  const listing = await sqlGet<{
    title: string
    delivery_type: string
    digital_content: string | null
    image_data: string | null
    images_json: string | null
  }>('select title, delivery_type, digital_content, image_data, images_json from listings where id = ?', [String(order.listing_id)])
  const buyer = await sqlGet<{ username: string; pgp_public_key: string | null }>(
    'select username, pgp_public_key from users where id = ?',
    [String(order.buyer_id)]
  )
  const seller = await sqlGet<{ username: string; pgp_public_key: string | null }>(
    'select username, pgp_public_key from users where id = ?',
    [String(order.seller_id)]
  )
  if (!listing || !buyer || !seller) return null
  const messages = await sqlAll(
    `select m.id, m.body, m.pgp_armored, m.created_at, u.username
       from messages m join users u on u.id = m.sender_id
      where m.order_id = ? order by m.created_at asc`,
    [orderId]
  )
  const escrow = (await sqlGet<Record<string, string | number | null>>('select * from escrow where order_id = ?', [orderId])) ?? null
  const review = await orderReview(orderId)
  const paid = PAID_ORDER_STATUSES.has(String(order.status))
  const multisigAddress = escrow?.multisig_address ? String(escrow.multisig_address) : ''
  const awaitingMultisig = order.payment_mode === 'escrow' && !multisigAddress
  const depositAddress = awaitingMultisig ? '' : multisigAddress || String(order.pay_address)
  const unpaidOpen = order.status === 'pending_payment'
  const bundle =
    !unpaidOpen || awaitingMultisig
      ? { amount: twelveDecimal(String(order.amount_xmr)), uri: '', qr: '' }
      : paymentBundle(depositAddress, String(order.amount_xmr), orderId)
  const digital =
    paid && listing.delivery_type === 'digital_instant' && (order.buyer_id === user.id || order.seller_id === user.id) ? listing.digital_content : null
  const counterpartyKey =
    order.buyer_id === user.id ? seller.pgp_public_key : order.seller_id === user.id ? buyer.pgp_public_key : seller.pgp_public_key || buyer.pgp_public_key
  return {
    id: orderId,
    status: order.status,
    paymentMode: order.payment_mode,
    amountXmr: unpaidOpen && !awaitingMultisig ? bundle.amount : twelveDecimal(String(order.amount_xmr)),
    payAddress: unpaidOpen ? depositAddress : '',
    uri: bundle.uri,
    qr: bundle.qr,
    awaitingMultisig,
    multisigAddress: multisigAddress || null,
    txid: order.txid,
    listingId: String(order.listing_id),
    listingTitle: listing.title,
    listingImage: listingImagesFromStored(listing.images_json, listing.image_data)[0] ?? null,
    deliveryType: listing.delivery_type,
    quantity: Math.max(1, Number(order.quantity ?? 1)),
    buyer: buyer.username,
    seller: seller.username,
    buyerPgpPublicKey: buyer.pgp_public_key,
    sellerPgpPublicKey: seller.pgp_public_key,
    counterpartyPgpPublicKey: counterpartyKey,
    role: order.buyer_id === user.id ? 'buyer' : order.seller_id === user.id ? 'seller' : 'mediator',
    messages,
    escrow,
    review,
    digital,
    shippingNote: order.shipping_note ? String(order.shipping_note) : null,
    createdAt: order.created_at
  }
}

export async function listOrders(user: BazaarUser) {
  await expireStaleOrders()
  return sqlAll(
    `select o.id, o.status, o.amount_xmr, o.payment_mode, o.created_at, o.buyer_id, o.seller_id, o.listing_id, l.title
       from orders o join listings l on l.id = o.listing_id
      where o.buyer_id = ? or o.seller_id = ? or o.mediator_id in (select id from mediators where user_id = ?)
      order by o.created_at desc`,
    [user.id, user.id, user.id]
  )
}

export async function listIncomingOrders(user: BazaarUser) {
  await expireStaleOrders()
  return sqlAll(
    `select o.id, o.status, o.amount_xmr, o.payment_mode, o.created_at, o.buyer_id, o.seller_id, o.listing_id, l.title
       from orders o join listings l on l.id = o.listing_id
      where o.seller_id = ?
      order by o.created_at desc`,
    [user.id]
  )
}

export async function addMessage(user: BazaarUser, orderId: string, body: string, pgp: boolean) {
  const order = await getOrder(user, orderId)
  if (!order) throw new BazaarError('Order not found.', 404)
  if (CLOSED_UNPAID_STATUSES.has(String(order.status))) throw new Error('This order is closed.')
  let text = body.trim()
  if (text.length < 1 || text.length > 8000) throw new Error('Message must be 1 to 8000 characters.')
  if (looksLikeSeed(text)) throw new Error('Do not paste a seed phrase or private key.')
  const armored = pgp || (text.includes('-----BEGIN PGP MESSAGE-----') && text.includes('-----END PGP MESSAGE-----'))
  if (armored) text = await validateCiphertext(text)
  await sqlRun('insert into messages (id, order_id, sender_id, body, pgp_armored, created_at) values (?, ?, ?, ?, ?, ?)', [
    newId('msg'),
    orderId,
    user.id,
    text,
    armored ? 1 : 0,
    nowIso()
  ])
}

export async function depositAddressForOrder(order: {
  id: string
  payment_mode: string
  pay_address: string
}): Promise<string> {
  if (order.payment_mode !== 'escrow') return order.pay_address
  const escrow = await sqlGet<{ multisig_address: string | null }>('select multisig_address from escrow where order_id = ?', [order.id])
  const multisig = escrow?.multisig_address?.trim() ?? ''
  if (!multisig) throw new Error('Save the shared 2-of-3 multisig address before verifying payment.')
  return multisig
}

export async function verifyOrderPayment(user: BazaarUser, orderId: string, txid: string, proof: string) {
  await expireStaleOrders()
  if (!/^ord_[a-z0-9]+$/.test(orderId)) throw new BazaarError('Order not found.', 404)
  const order = await sqlGet<{
    id: string
    buyer_id: string
    status: string
    amount_xmr: string
    pay_address: string
    listing_id: string
    payment_mode: string
  }>('select id, buyer_id, status, amount_xmr, pay_address, listing_id, payment_mode from orders where id = ?', [orderId])
  if (!order) throw new BazaarError('Order not found.', 404)
  if (order.buyer_id !== user.id) throw new BazaarError('Only the buyer can submit a payment proof.', 403)
  if (txid.length > 64 || proof.length > 4000) throw new Error('Payment proof is too long.')
  if (CLOSED_UNPAID_STATUSES.has(order.status)) throw new Error('This order is no longer awaiting payment.')
  if (PAID_ORDER_STATUSES.has(order.status)) return { paid: true, status: 'paid', reason: 'already confirmed' }
  if (order.status !== 'pending_payment') throw new Error('This order is no longer awaiting payment.')

  const used = async (id: string) => Boolean(await sqlGet('select id from orders where txid = ?', [id]))
  const address = await depositAddressForOrder(order)

  const result = await verifyOnChain({
    txid,
    proof,
    address,
    amount: order.amount_xmr,
    alreadyUsed: used
  })
  if (result.paid && result.txid) await markPaid(order.id, order.listing_id, result.txid)
  return result
}

async function decrementListingStock(listingId: string, quantity: number) {
  await sqlRun('update listings set stock = stock - ? where id = ? and stock >= ?', [quantity, listingId, quantity])
  const listing = await sqlGet<{ stock: number | string; status: string }>('select stock, status from listings where id = ?', [listingId])
  if (listing && Number(listing.stock) <= 0 && listing.status === 'active') {
    await sqlRun(`update listings set status = 'sold' where id = ? and status = 'active'`, [listingId])
  }
}

async function notifyOrderStatus(orderId: string, actorId: string, status: string) {
  const order = await sqlGet<{ buyer_id: string; seller_id: string }>(
    'select buyer_id, seller_id from orders where id = ?',
    [orderId]
  )
  if (!order) return
  const otherId = actorId === order.buyer_id ? order.seller_id : order.buyer_id
  const other = await sqlGet<{ username: string }>('select username from users where id = ?', [otherId])
  if (!other) return
  await notifyUser({
    username: other.username,
    type: 'order_status',
    title: 'Order update',
    body: `Order status is now ${status.replaceAll('_', ' ')}.`,
    href: `/bazaar/orders/${orderId}`
  })
}

export async function markPaid(orderId: string, listingId: string, txid: string) {
  await expireStaleOrders()
  const listing = await sqlGet<{ delivery_type: string }>('select delivery_type from listings where id = ?', [listingId])
  if (!listing) throw new Error('Listing is not available.')
  const current = await sqlGet<{ status: string; quantity: number | string | null; buyer_id: string }>(
    'select status, quantity, buyer_id from orders where id = ?',
    [orderId]
  )
  if (!current || current.status !== 'pending_payment') return
  const instant = listing.delivery_type === 'digital_instant'
  const updated = await sqlGet<{ id: string }>(
    `update orders set status = ?, txid = ?, sandbox = ?, paid_at = ?, fulfilled_at = ? where id = ? and status = 'pending_payment' returning id`,
    [instant ? 'fulfilled' : 'payment_verified', txid, 0, nowIso(), instant ? nowIso() : null, orderId]
  )
  if (!updated) return
  await decrementListingStock(listingId, Math.max(1, Number(current.quantity ?? 1)))
  await notifyOrderStatus(orderId, current.buyer_id, instant ? 'fulfilled' : 'payment_verified')
}

export async function cancelOrder(user: BazaarUser, orderId: string) {
  await expireStaleOrders()
  if (!/^ord_[a-z0-9]+$/.test(orderId)) throw new BazaarError('Order not found.', 404)
  const order = await sqlGet<{ buyer_id: string; seller_id: string; status: string }>('select buyer_id, seller_id, status from orders where id = ?', [
    orderId
  ])
  if (!order) throw new BazaarError('Order not found.', 404)
  if (order.buyer_id !== user.id && order.seller_id !== user.id) throw new BazaarError('Only the buyer or seller can cancel this order.', 403)
  if (order.status !== 'pending_payment') throw new Error('Only unpaid orders can be cancelled.')
  await sqlRun(`update orders set status = 'cancelled' where id = ? and status = 'pending_payment'`, [orderId])
  await notifyOrderStatus(orderId, user.id, 'cancelled')
}

export async function advanceOrder(
  user: BazaarUser,
  orderId: string,
  action: 'fulfill' | 'complete' | 'dispute',
  extra: { shippingNote?: string } = {}
) {
  await expireStaleOrders()
  if (!/^ord_[a-z0-9]+$/.test(orderId)) throw new BazaarError('Order not found.', 404)
  const order = await sqlGet<{ buyer_id: string; seller_id: string; status: string; listing_id: string; mediator_id: string | null }>(
    'select * from orders where id = ?',
    [orderId]
  )
  if (!order) throw new BazaarError('Order not found.', 404)
  const mediator = order.mediator_id ? await sqlGet<{ user_id: string }>('select user_id from mediators where id = ?', [order.mediator_id]) : undefined
  const participant = order.buyer_id === user.id || order.seller_id === user.id || mediator?.user_id === user.id
  if (!participant) throw new BazaarError('You cannot update this order.', 403)
  if (action === 'fulfill') {
    if (order.seller_id !== user.id) throw new BazaarError('Only the seller can mark an order fulfilled.', 403)
    if (order.status !== 'payment_verified') throw new Error('Payment is not verified yet.')
    const note = String(extra.shippingNote ?? '').trim()
    if (note.length > 1000) throw new Error('Shipping note must be 1000 characters or fewer.')
    if (note && looksLikeSeed(note)) throw new Error('Do not paste a seed phrase or private key.')
    await sqlRun('update orders set status = ?, fulfilled_at = ?, shipping_note = ? where id = ?', [
      'fulfilled',
      nowIso(),
      note || null,
      orderId
    ])
    await notifyOrderStatus(orderId, user.id, 'fulfilled')
  } else if (action === 'complete') {
    if (order.buyer_id !== user.id) throw new BazaarError('Only the buyer can complete an order.', 403)
    if (order.status !== 'fulfilled') throw new Error('The order is not fulfilled yet.')
    await sqlRun('update orders set status = ?, completed_at = ? where id = ?', ['completed', nowIso(), orderId])
    await sqlRun('update users set completed_trades = completed_trades + 1 where id = ?', [order.seller_id])
    await notifyOrderStatus(orderId, user.id, 'completed')
  } else {
    if (order.buyer_id !== user.id && order.seller_id !== user.id) throw new BazaarError('Only the buyer or seller can dispute.', 403)
    if (order.status !== 'payment_verified' && order.status !== 'fulfilled') throw new Error('This order cannot be disputed here.')
    await sqlRun('update orders set status = ? where id = ?', ['disputed', orderId])
    await notifyOrderStatus(orderId, user.id, 'disputed')
  }
}

export async function addReview(user: BazaarUser, orderId: string, rating: number, body: string) {
  await addBuyerReview(user, orderId, rating, body)
}

export async function updateEscrow(user: BazaarUser, orderId: string, body: Record<string, unknown>) {
  const view = await getOrder(user, orderId)
  if (!view || view.paymentMode !== 'escrow') throw new Error('This order is not in escrow.')
  const payload = String(body.payload ?? '')
  if (payload.length > 8000) throw new Error('Escrow payload is too long.')
  if (payload && looksLikeSeed(payload)) throw new Error('Escrow accepts multisig sync payloads only. Never paste a seed or spend key.')
  const role = view.role
  if (body.multisigAddress !== undefined && body.multisigAddress !== null && String(body.multisigAddress).trim() !== '') {
    await saveEscrowMultisigAddress(user, orderId, String(body.multisigAddress), String(view.status))
  }
  if (payload) {
    if (role === 'buyer') await sqlRun('update escrow set buyer_payload = ?, updated_at = ? where order_id = ?', [payload, nowIso(), orderId])
    else if (role === 'seller') await sqlRun('update escrow set seller_payload = ?, updated_at = ? where order_id = ?', [payload, nowIso(), orderId])
    else if (role === 'mediator') await sqlRun('update escrow set mediator_payload = ?, updated_at = ? where order_id = ?', [payload, nowIso(), orderId])
    else throw new BazaarError('You cannot update this escrow.', 403)
  }
  if (body.clearSignoff) {
    if (view.status !== 'pending_payment') throw new Error('Signoffs are locked after payment.')
    if (role === 'buyer') await sqlRun('update escrow set buyer_signoff = 0, updated_at = ? where order_id = ?', [nowIso(), orderId])
    else if (role === 'seller') await sqlRun('update escrow set seller_signoff = 0, updated_at = ? where order_id = ?', [nowIso(), orderId])
    else if (role === 'mediator') await sqlRun('update escrow set mediator_signoff = 0, updated_at = ? where order_id = ?', [nowIso(), orderId])
    else throw new BazaarError('You cannot update this escrow.', 403)
  }
  if (body.signoff) {
    if (role === 'buyer') await sqlRun('update escrow set buyer_signoff = 1, updated_at = ? where order_id = ?', [nowIso(), orderId])
    else if (role === 'seller') await sqlRun('update escrow set seller_signoff = 1, updated_at = ? where order_id = ?', [nowIso(), orderId])
    else if (role === 'mediator') await sqlRun('update escrow set mediator_signoff = 1, updated_at = ? where order_id = ?', [nowIso(), orderId])
    else throw new BazaarError('You cannot update this escrow.', 403)
  }
  if (typeof body.stage === 'string') {
    if (!['preparation', 'deposit', 'decision', 'payout'].includes(body.stage)) throw new Error('Unknown escrow stage.')
    if ((body.stage === 'decision' || body.stage === 'payout') && role !== 'mediator') {
      throw new BazaarError('Only the mediator can move escrow to decision or payout.', 403)
    }
    await sqlRun('update escrow set stage = ?, updated_at = ? where order_id = ?', [body.stage, nowIso(), orderId])
  }
  if (body.decision === 'release' || body.decision === 'refund') {
    if (role !== 'mediator') throw new BazaarError('Only the mediator records the escrow decision.', 403)
    await sqlRun('update escrow set decision = ?, stage = ?, updated_at = ? where order_id = ?', [String(body.decision), 'payout', nowIso(), orderId])
  }
}

export async function sellerProfile(username: string, viewer?: BazaarUser | null) {
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return null
  const user = await sqlGet<Record<string, string | number | null>>(
    'select id, username, bio, bonded, bond_xmr, completed_trades, pgp_fingerprint, pgp_public_key, avatar_url, is_banned, is_muted, ban_reason from users where username = ?',
    [username]
  )
  if (!user) return null
  const listings = (await searchListings({})).filter(item => item.seller === username)
  const reputation = await sellerReputation(String(user.username))
  const follows = await followStats(String(user.username), viewer)
  const shop = await shopPublicFields(String(user.id))
  const recentReviews = reputation.reviews.slice(0, 8)
  return {
    username: String(user.username),
    isAdmin: isBazaarAdminUsername(String(user.username)),
    bio: String(user.bio ?? ''),
    bonded: Boolean(user.bonded),
    bondXmr: String(user.bond_xmr ?? '0'),
    completedTrades: Number(user.completed_trades),
    pgpFingerprint: user.pgp_fingerprint ? String(user.pgp_fingerprint) : null,
    pgpPublicKey: user.pgp_public_key ? String(user.pgp_public_key) : null,
    avatarUrl: publicAvatarImage(user.avatar_url ? String(user.avatar_url) : null),
    rating: reputation.avgRating,
    reviewCount: reputation.reviewCount,
    avgRating: reputation.avgRating,
    listings,
    reviews: reputation.reviews,
    recentReviews,
    followerCount: follows.followerCount,
    isFollowing: follows.isFollowing,
    bannerUrl: shop.bannerUrl,
    shippingPolicy: shop.shippingPolicy,
    pgpIdentityProof: shop.pgpIdentityProof,
    pgpProofVerified: shop.pgpProofVerified,
    isBanned: asFlag(user.is_banned),
    isMuted: asFlag(user.is_muted),
    banReason: user.ban_reason ? String(user.ban_reason) : null
  }
}

export async function sellerListings(user: BazaarUser) {
  const rows = await sqlAll<ListingRow>(`${LISTING_SELECT} where l.seller_id = ? and l.status <> 'removed' order by l.created_at desc`, [user.id])
  return rows.map(row => ({
    ...publicListing(row),
    images: listingImagesFromStored(row.images_json, row.image_data),
    status: row.status,
    description: row.description,
    shipsFrom: row.ships_from,
    auctionEndsAt: row.auction_ends_at,
    paymentDirect: Boolean(row.payment_direct),
    paymentEscrow: Boolean(row.payment_escrow)
  }))
}

async function saveEscrowMultisigAddress(user: BazaarUser, orderId: string, raw: string, status: string) {
  const address = raw.trim()
  if (address.length > 106) throw new Error('Enter a valid mainnet Monero address.')
  if (looksLikeSeed(address) || /spend.?key|private.?key|mnemonic|seed/i.test(address)) {
    throw new Error('Never paste a seed phrase or private key.')
  }
  if (!isValidMoneroAddress(address) || !(await addressAccepted(address))) {
    throw new Error('Enter a valid mainnet Monero multisig address.')
  }
  if (status !== 'pending_payment') throw new Error('The deposit address is locked after payment.')
  const order = await sqlGet<{ buyer_id: string; seller_id: string; mediator_id: string | null; payment_mode: string }>(
    'select buyer_id, seller_id, mediator_id, payment_mode from orders where id = ?',
    [orderId]
  )
  if (!order || order.payment_mode !== 'escrow') throw new Error('This order is not in escrow.')
  const mediator = order.mediator_id ? await sqlGet<{ user_id: string }>('select user_id from mediators where id = ?', [order.mediator_id]) : undefined
  const allowed = order.buyer_id === user.id || order.seller_id === user.id || mediator?.user_id === user.id
  if (!allowed) throw new BazaarError('You cannot update this escrow.', 403)
  const escrow = await sqlGet<{
    multisig_address: string | null
    buyer_signoff: number
    seller_signoff: number
    mediator_signoff: number
  }>('select multisig_address, buyer_signoff, seller_signoff, mediator_signoff from escrow where order_id = ?', [orderId])
  const signed = Boolean(escrow?.buyer_signoff || escrow?.seller_signoff || escrow?.mediator_signoff)
  const existing = escrow?.multisig_address?.trim() ?? ''
  if (signed && existing && existing !== address) {
    throw new Error('Clear participant signoffs before changing the multisig address.')
  }
  if (signed && existing === address) return
  await sqlRun('update escrow set multisig_address = ?, updated_at = ? where order_id = ?', [address, nowIso(), orderId])
  await sqlRun('update orders set pay_address = ? where id = ? and status = ?', [address, orderId, 'pending_payment'])
}

type MediatorProfileInput = {
  displayName: string
  blurb: string
  feeNote: string
  region: string
  languages: string
}

function parseMediatorProfile(body: Record<string, unknown>, fallbackName: string): MediatorProfileInput {
  const displayName = String(body.displayName ?? fallbackName).trim()
  const blurb = String(body.blurb ?? '').trim()
  const feeNote = String(body.feeNote ?? '').trim()
  const region = String(body.region ?? '').trim()
  const languages = String(body.languages ?? '').trim()
  if (displayName.length < 3 || displayName.length > 60) throw new Error('Display name must be 3 to 60 characters.')
  if (blurb.length < 8 || blurb.length > 400) throw new Error('Blurb must be 8 to 400 characters.')
  if (feeNote.length < 3 || feeNote.length > 160) throw new Error('Fee note must be 3 to 160 characters.')
  if (region.length < 2 || region.length > 60) throw new Error('Region must be 2 to 60 characters.')
  if (languages.length < 2 || languages.length > 80) throw new Error('Languages must be 2 to 80 characters.')
  for (const value of [displayName, blurb, feeNote, region, languages]) {
    if (looksLikeSeed(value)) throw new Error('Do not paste a seed phrase or private key.')
  }
  return { displayName, blurb, feeNote, region, languages }
}

function publicMediator<T extends { avatar_url?: string | null; username: string }>(row: T) {
  const avatarUrl = publicAvatarImage(row.avatar_url)
  return { ...row, avatar_url: avatarUrl, avatarUrl, isAdmin: isBazaarAdminUsername(row.username) }
}

export async function myMediatorProfile(user: BazaarUser) {
  const row = await sqlGet<{
    id: string
    display_name: string
    blurb: string
    fee_note: string
    region: string
    languages: string
    username: string
    avatar_url: string | null
  }>(
    `select m.id, m.display_name, m.blurb, m.fee_note, m.region, m.languages, u.username, u.avatar_url
       from mediators m join users u on u.id = m.user_id
      where m.user_id = ? and m.active = 1`,
    [user.id]
  )
  return row ? publicMediator(row) : null
}

export async function saveMediatorProfile(user: BazaarUser, body: Record<string, unknown>) {
  const profile = parseMediatorProfile(body, user.username)
  const existing = await sqlGet<{ id: string; active: number }>('select id, active from mediators where user_id = ?', [user.id])
  if (existing) {
    await sqlRun(
      `update mediators set display_name = ?, blurb = ?, fee_note = ?, region = ?, languages = ?, active = 1 where id = ? and user_id = ?`,
      [profile.displayName, profile.blurb, profile.feeNote, profile.region, profile.languages, existing.id, user.id]
    )
    return myMediatorProfile(user)
  }
  const id = newId('med')
  await sqlRun(
    `insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages, active)
     values (?, ?, ?, ?, ?, ?, ?, 1)`,
    [id, user.id, profile.displayName, profile.blurb, profile.feeNote, profile.region, profile.languages]
  )
  return myMediatorProfile(user)
}

export async function unregisterMediator(user: BazaarUser) {
  const existing = await sqlGet<{ id: string }>('select id from mediators where user_id = ? and active = 1', [user.id])
  if (!existing) throw new BazaarError('You are not registered as a mediator.', 400)
  const open = await sqlGet<{ id: string }>(
    `select id from orders where mediator_id = ? and payment_mode = 'escrow' and status not in ('completed', 'cancelled', 'expired') limit 1`,
    [existing.id]
  )
  if (open) throw new Error('Finish open escrow orders before unregistering as a mediator.')
  const used = await sqlGet<{ id: string }>('select id from orders where mediator_id = ? limit 1', [existing.id])
  if (used) {
    await sqlRun('update mediators set active = 0 where id = ? and user_id = ?', [existing.id, user.id])
  } else {
    await sqlRun('delete from mediators where id = ? and user_id = ?', [existing.id, user.id])
  }
}

export async function listMediators() {
  const rows = await sqlAll<{
    id: string
    display_name: string
    blurb: string
    fee_note: string
    region: string
    languages: string
    username: string
    pgp_fingerprint: string | null
    completed_trades: number
    avatar_url: string | null
  }>(
    `select m.id, m.display_name, m.blurb, m.fee_note, m.region, m.languages, u.username, u.pgp_fingerprint, u.completed_trades, u.avatar_url
       from mediators m join users u on u.id = m.user_id
      where m.active = 1`
  )
  return rows.map(publicMediator)
}

export async function getSellerPay(userId: string) {
  let row = await sqlGet<{ mode: string; webhook_secret: string | null; agent_url: string | null; min_confirmations: number }>(
    'select mode, webhook_secret, agent_url, min_confirmations from seller_pay where user_id = ?',
    [userId]
  )
  if (!row) {
    const secret = randomBytes(32).toString('hex')
    await sqlRun('insert into seller_pay (user_id, mode, webhook_secret) values (?, ?, ?)', [userId, 'proof', secret])
    row = { mode: 'proof', webhook_secret: secret, agent_url: null, min_confirmations: 1 }
  } else if (!row.webhook_secret) {
    const secret = randomBytes(32).toString('hex')
    await sqlRun('update seller_pay set webhook_secret = ? where user_id = ?', [secret, userId])
    row.webhook_secret = secret
  }
  return row
}

export async function saveSellerPay(userId: string, body: Record<string, unknown>) {
  await getSellerPay(userId)
  const mode = body.mode === 'watch' ? 'watch' : 'proof'
  const agentUrl = String(body.agentUrl ?? '').trim()
  if (agentUrl) await assertAgentUrl(agentUrl)
  const token = String(body.agentToken ?? '').trim()
  if (token.length > 200) throw new Error('Agent token is too long.')
  if (mode === 'watch' && !agentUrl) throw new Error('Watch mode needs an agent URL.')
  // The saved URL is a seller note. Payment confirmation arrives only as a signed inbound webhook.
  await sqlRun('update seller_pay set mode = ?, agent_url = ?, agent_token = coalesce(nullif(?, \'\'), agent_token) where user_id = ?', [
    mode,
    agentUrl || null,
    token,
    userId
  ])
  return getSellerPay(userId)
}

async function ownedListing(user: BazaarUser, listingId: string) {
  if (!/^lst_[a-z0-9]+$/.test(listingId)) throw new BazaarError('Listing not found.', 404)
  const listing = await sqlGet<{ id: string; seller_id: string; status: string }>('select id, seller_id, status from listings where id = ?', [listingId])
  if (!listing) throw new BazaarError('Listing not found.', 404)
  if (listing.seller_id !== user.id) throw new BazaarError('Only the seller can change this listing.', 403)
  return listing
}

export async function updateListing(user: BazaarUser, listingId: string, body: Record<string, unknown>) {
  await ownedListing(user, listingId)
  const current = await sqlGet<{ payment_direct: number; payment_escrow: number; ships_from: string | null }>(
    'select payment_direct, payment_escrow, ships_from from listings where id = ?',
    [listingId]
  )
  const title = String(body.title ?? '').trim()
  const summary = String(body.summary ?? '').trim()
  const description = String(body.description ?? '').trim()
  const price = String(body.priceXmr ?? '').trim()
  if (title.length < 3 || title.length > 80) throw new Error('Title must be 3 to 80 characters.')
  if (summary.length < 8 || summary.length > 200) throw new Error('Summary must be 8 to 200 characters.')
  if (description.length < 20 || description.length > 8000) throw new Error('Description must be 20 to 8000 characters.')
  if (!validAmount(price) || price.length > 32) throw new Error('Price must be a positive XMR amount with up to 12 decimals.')
  const category = await resolveListingCategory(user.id, body)
  const stock = parseStock(body.stock)
  const shipsFrom = body.shipsFrom === undefined ? (current?.ships_from ?? '') : String(body.shipsFrom ?? '').trim()
  if (shipsFrom.length > 80) throw new Error('Ships-from text is too long.')
  if (shipsFrom && looksLikeSeed(shipsFrom)) throw new Error('Do not paste a seed phrase or private key.')
  const paymentDirect = body.paymentDirect === undefined ? Number(current?.payment_direct ?? 1) : body.paymentDirect === false ? 0 : 1
  const paymentEscrow = body.paymentEscrow === undefined ? Number(current?.payment_escrow ?? 0) : body.paymentEscrow ? 1 : 0
  if (!paymentDirect && !paymentEscrow) throw new Error('Enable direct XMRPay, escrow, or both.')
  const photos = body.images === undefined && body.image === undefined ? undefined : serializeListingImages(parseListingImages(body))
  if (photos === undefined) {
    await sqlRun(
      `update listings set title = ?, summary = ?, description = ?, price_xmr = ?, category = ?, stock = ?, ships_from = ?, payment_direct = ?, payment_escrow = ? where id = ? and seller_id = ?`,
      [title, summary, description, price, category, stock, shipsFrom || null, paymentDirect, paymentEscrow, listingId, user.id]
    )
  } else {
    await sqlRun(
      `update listings set title = ?, summary = ?, description = ?, price_xmr = ?, category = ?, stock = ?, ships_from = ?, payment_direct = ?, payment_escrow = ?, image_data = ?, images_json = ? where id = ? and seller_id = ?`,
      [title, summary, description, price, category, stock, shipsFrom || null, paymentDirect, paymentEscrow, photos.cover, photos.imagesJson, listingId, user.id]
    )
  }
  if (body.status === 'active' || body.status === 'paused' || body.status === 'sold') {
    await setListingStatus(user, listingId, body.status)
  }
}

export async function setListingStatus(user: BazaarUser, listingId: string, status: 'active' | 'paused' | 'removed' | 'sold') {
  const listing = await ownedListing(user, listingId)
  if (listing.status === 'removed') throw new Error('This listing was removed.')
  if (status === 'removed') {
    const open = await sqlGet<{ id: string }>(
      `select id from orders where listing_id = ? and status not in ('completed', 'disputed', 'cancelled', 'expired') limit 1`,
      [listingId]
    )
    if (open) throw new Error('Finish or dispute open orders before removing this listing.')
  }
  if (status === 'active') {
    const row = await sqlGet<{ stock: number | string }>('select stock from listings where id = ?', [listingId])
    if (Number(row?.stock ?? 0) <= 0) throw new Error('Restock this listing before making it active.')
  }
  await sqlRun('update listings set status = ? where id = ? and seller_id = ?', [status, listingId, user.id])
}

export async function updateBio(user: BazaarUser, bio: string) {
  const text = bio.trim()
  if (text.length > 400) throw new Error('Bio must be 400 characters or fewer.')
  if (text && looksLikeSeed(text)) throw new Error('Do not paste a seed phrase or private key.')
  await sqlRun('update users set bio = ? where id = ?', [text, user.id])
  return text
}

export async function logWebhook(entry: { orderId?: string; event?: string; txid?: string; accepted: boolean; reason: string }) {
  await sqlRun('insert into webhook_logs (id, order_id, event, txid, accepted, reason, created_at) values (?, ?, ?, ?, ?, ?, ?)', [
    newId('whl'),
    entry.orderId ?? null,
    entry.event ?? null,
    entry.txid ?? null,
    entry.accepted ? 1 : 0,
    entry.reason,
    nowIso()
  ])
}
