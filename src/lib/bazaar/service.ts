import { isValidMoneroAddress } from '@/lib/monero-address'
import { bazaarDb, newId, nowIso } from './db'
import { SAMPLE_ADDRESSES } from './seed'
import { compareXmr, usdEstimate, validAmount } from './money'
import { addressAccepted, makeOrderAmount, paymentBundle, sandboxEnabled, SANDBOX_PROOF, validTxid, verifyOnChain } from './xmrpay'
import type { BazaarUser } from './auth'
import { looksLikeSeed } from './http'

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
  created_at: string
  seller_name: string
  bonded: number
  completed_trades: number
  pgp_fingerprint: string | null
  rating: number | null
  review_count: number
}

const LISTING_SELECT = `
  select l.*, u.username as seller_name, u.bonded, u.completed_trades, u.pgp_fingerprint,
         (select avg(rating) from reviews r where r.seller_id = l.seller_id) as rating,
         (select count(*) from reviews r where r.seller_id = l.seller_id) as review_count
    from listings l join users u on u.id = l.seller_id
`

export function searchListings(query: {
  q?: string
  category?: string
  sort?: string
  pay?: string
}) {
  const where = ["l.status = 'active'"]
  const params: Array<string> = []
  if (query.q) {
    where.push('(l.title like ? or l.summary like ? or l.description like ? or u.username like ?)')
    const like = `%${query.q}%`
    params.push(like, like, like, like)
  }
  if (query.category) {
    where.push('l.category = ?')
    params.push(query.category)
  }
  if (query.pay === 'direct') where.push('l.payment_direct = 1')
  if (query.pay === 'escrow') where.push('l.payment_escrow = 1')
  if (query.pay === 'bonded') where.push('u.bonded = 1')

  let order = 'l.created_at desc'
  if (query.sort === 'price_asc') order = 'cast(l.price_xmr as real) asc'
  if (query.sort === 'price_desc') order = 'cast(l.price_xmr as real) desc'
  if (query.sort === 'trusted') order = 'u.bonded desc, u.completed_trades desc, rating desc'

  const rows = bazaarDb()
    .prepare(`${LISTING_SELECT} where ${where.join(' and ')} order by ${order}`)
    .all(...params) as ListingRow[]
  return rows.map(publicListing)
}

export function getListing(id: string) {
  const row = bazaarDb().prepare(`${LISTING_SELECT} where l.id = ?`).get(id) as ListingRow | undefined
  if (!row) return null
  const bids = bazaarDb()
    .prepare(
      `select b.amount_xmr, b.created_at, u.username
         from bids b join users u on u.id = b.bidder_id
        where b.listing_id = ? order by cast(b.amount_xmr as real) desc, b.created_at asc`
    )
    .all(id) as Array<{ amount_xmr: string; created_at: string; username: string }>
  return { ...publicListing(row), description: row.description, bids, auctionEndsAt: row.auction_ends_at, shipsFrom: row.ships_from }
}

function publicListing(row: ListingRow) {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    category: row.category,
    deliveryType: row.delivery_type,
    priceXmr: row.price_xmr,
    usd: usdEstimate(row.price_xmr),
    paymentDirect: Boolean(row.payment_direct),
    paymentEscrow: Boolean(row.payment_escrow),
    seller: row.seller_name,
    bonded: Boolean(row.bonded),
    completedTrades: row.completed_trades,
    pgpVerified: Boolean(row.pgp_fingerprint),
    escrowEnabled: Boolean(row.payment_escrow),
    rating: row.rating ? Number(row.rating).toFixed(1) : null,
    reviewCount: row.review_count,
    createdAt: row.created_at,
    auction: row.category === 'auctions'
  }
}

export async function createListing(user: BazaarUser, body: Record<string, unknown>) {
  const title = String(body.title ?? '').trim()
  const summary = String(body.summary ?? '').trim()
  const description = String(body.description ?? '').trim()
  const category = String(body.category ?? '')
  const delivery = String(body.deliveryType ?? '')
  const price = String(body.priceXmr ?? '').trim()
  const address = String(body.xmrAddress ?? user.xmr_address ?? '').trim()
  const categories = ['products', 'services', 'digital', 'jobs', 'auctions', 'local']
  const deliveries = ['physical', 'digital_instant', 'service', 'local']
  if (title.length < 3 || title.length > 80) throw new Error('Title must be 3 to 80 characters.')
  if (summary.length < 8 || description.length < 20) throw new Error('Add a short summary and a fuller description.')
  if (!categories.includes(category) || !deliveries.includes(delivery)) throw new Error('Choose a category and delivery type.')
  if (!validAmount(price)) throw new Error('Price must be a positive XMR amount with up to 12 decimals.')
  if (!isValidMoneroAddress(address) || !(await addressAccepted(address))) {
    throw new Error('Enter a valid mainnet Monero address you control.')
  }
  const id = newId('lst')
  bazaarDb()
    .prepare(
      `insert into listings (id, seller_id, title, summary, description, category, delivery_type, price_xmr, payment_direct, payment_escrow, xmr_address, status, auction_ends_at, digital_content, ships_from, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`
    )
    .run(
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
      category === 'auctions' ? String(body.auctionEndsAt || '') || null : null,
      delivery === 'digital_instant' ? String(body.digitalContent ?? '') : null,
      String(body.shipsFrom ?? '') || null,
      nowIso()
    )
  if (!user.xmr_address) {
    bazaarDb().prepare('update users set xmr_address = ? where id = ?').run(address, user.id)
  }
  return id
}

export function placeBid(user: BazaarUser, listingId: string, amount: string) {
  const listing = bazaarDb().prepare('select * from listings where id = ?').get(listingId) as ListingRow | undefined
  if (!listing || listing.category !== 'auctions') throw new Error('This listing is not an auction.')
  if (listing.seller_id === user.id) throw new Error('You cannot bid on your own auction.')
  if (!listing.auction_ends_at || Date.parse(listing.auction_ends_at) <= Date.now()) throw new Error('This auction has ended.')
  if (!validAmount(amount)) throw new Error('Enter a valid bid.')
  const high = bazaarDb()
    .prepare('select amount_xmr from bids where listing_id = ? order by cast(amount_xmr as real) desc limit 1')
    .get(listingId) as { amount_xmr: string } | undefined
  const floor = high?.amount_xmr ?? listing.price_xmr
  if (compareXmr(amount, floor) <= 0) throw new Error(`Bid must be above ${floor} XMR.`)
  bazaarDb().prepare('insert into bids (id, listing_id, bidder_id, amount_xmr, created_at) values (?, ?, ?, ?, ?)').run(newId('bid'), listingId, user.id, amount, nowIso())
}

export async function createOrder(user: BazaarUser, body: Record<string, unknown>) {
  const listing = bazaarDb().prepare('select * from listings where id = ?').get(String(body.listingId ?? '')) as
    | (ListingRow & { seller_id: string })
    | undefined
  if (!listing || listing.status !== 'active') throw new Error('Listing is not available.')
  if (listing.seller_id === user.id) throw new Error('You cannot buy your own listing.')
  const mode = body.paymentMode === 'escrow' ? 'escrow' : 'direct'
  if (mode === 'direct' && !listing.payment_direct) throw new Error('This listing does not accept direct payment.')
  if (mode === 'escrow' && !listing.payment_escrow) throw new Error('This listing does not offer escrow.')
  let mediatorId: string | null = null
  if (mode === 'escrow') {
    mediatorId = String(body.mediatorId ?? '')
    const mediator = bazaarDb().prepare('select id from mediators where id = ?').get(mediatorId)
    if (!mediator) throw new Error('Choose a mediator.')
  }

  let price = listing.price_xmr
  if (listing.category === 'auctions') {
    if (!listing.auction_ends_at || Date.parse(listing.auction_ends_at) > Date.now()) throw new Error('Checkout opens when the auction ends.')
    const high = bazaarDb()
      .prepare('select bidder_id, amount_xmr from bids where listing_id = ? order by cast(amount_xmr as real) desc limit 1')
      .get(listing.id) as { bidder_id: string; amount_xmr: string } | undefined
    if (!high || high.bidder_id !== user.id) throw new Error('Only the winning bidder can check out.')
    price = high.amount_xmr
  }

  const amount = makeOrderAmount(price)
  let payAddress = listing.xmr_address
  const settings = sellerSettings(listing.seller_id)
  if (settings.mode === 'watch' && settings.agent_url && settings.agent_token) {
    const created = await createAgentOrder(settings.agent_url, settings.agent_token, amount)
    if (created) payAddress = created
  }

  const id = newId('ord')
  bazaarDb()
    .prepare(
      `insert into orders (id, listing_id, buyer_id, seller_id, mediator_id, payment_mode, status, amount_xmr, pay_address, created_at)
       values (?, ?, ?, ?, ?, ?, 'pending_payment', ?, ?, ?)`
    )
    .run(id, listing.id, user.id, listing.seller_id, mediatorId, mode, amount, payAddress, nowIso())
  if (mode === 'escrow') {
    bazaarDb().prepare('insert into escrow (order_id, stage, updated_at) values (?, ?, ?)').run(id, 'preparation', nowIso())
  }
  return id
}

function sellerSettings(userId: string) {
  const row = bazaarDb().prepare('select * from seller_pay where user_id = ?').get(userId) as
    | { mode: string; webhook_secret: string | null; agent_url: string | null; agent_token: string | null }
    | undefined
  return row ?? { mode: 'proof', webhook_secret: null, agent_url: null, agent_token: null }
}

async function createAgentOrder(agentUrl: string, token: string, amount: string): Promise<string | null> {
  const url = assertAgentUrl(agentUrl)
  const response = await fetch(new URL('/order', url), {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ amount }),
    redirect: 'error',
    signal: AbortSignal.timeout(5000)
  })
  if (!response.ok) return null
  const data = (await response.json()) as { address?: string }
  return data.address && isValidMoneroAddress(data.address) && (await addressAccepted(data.address)) ? data.address : null
}

export function assertAgentUrl(raw: string): URL {
  const url = new URL(raw)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Agent URL must be http or https.')
  if (url.username || url.password) throw new Error('Agent URL must not include credentials.')
  const host = url.hostname.toLowerCase()
  if (host === 'metadata.google.internal' || host.endsWith('.internal') || host === '169.254.169.254') {
    throw new Error('That agent host is not allowed.')
  }
  return url
}

export function getOrder(user: BazaarUser, orderId: string) {
  const order = bazaarDb().prepare('select * from orders where id = ?').get(orderId) as Record<string, string | number | null> | undefined
  if (!order) return null
  const mediator = order.mediator_id
    ? (bazaarDb().prepare('select user_id from mediators where id = ?').get(String(order.mediator_id)) as { user_id: string } | undefined)
    : undefined
  const allowed = order.buyer_id === user.id || order.seller_id === user.id || mediator?.user_id === user.id
  if (!allowed) return null
  const listing = bazaarDb().prepare('select title, delivery_type, digital_content from listings where id = ?').get(String(order.listing_id)) as {
    title: string
    delivery_type: string
    digital_content: string | null
  }
  const buyer = bazaarDb().prepare('select username from users where id = ?').get(String(order.buyer_id)) as { username: string }
  const seller = bazaarDb().prepare('select username from users where id = ?').get(String(order.seller_id)) as { username: string }
  const messages = bazaarDb()
    .prepare(
      `select m.id, m.body, m.pgp_armored, m.created_at, u.username
         from messages m join users u on u.id = m.sender_id
        where m.order_id = ? order by m.created_at asc`
    )
    .all(orderId)
  const escrow = bazaarDb().prepare('select * from escrow where order_id = ?').get(orderId) ?? null
  const review = bazaarDb().prepare('select rating, body from reviews where order_id = ?').get(orderId) ?? null
  const paid = order.status !== 'pending_payment'
  const bundle = paymentBundle(String(order.pay_address), String(order.amount_xmr), orderId)
  const digital =
    paid && listing.delivery_type === 'digital_instant' && (order.buyer_id === user.id || order.seller_id === user.id)
      ? listing.digital_content
      : null
  return {
    id: orderId,
    status: order.status,
    paymentMode: order.payment_mode,
    amountXmr: bundle.amount,
    usd: usdEstimate(bundle.amount),
    payAddress: order.pay_address,
    uri: bundle.uri,
    qr: bundle.qr,
    sandbox: sandboxEnabled(),
    sampleAddress: SAMPLE_ADDRESSES.has(String(order.pay_address)),
    txid: order.txid,
    listingTitle: listing.title,
    deliveryType: listing.delivery_type,
    buyer: buyer.username,
    seller: seller.username,
    role: order.buyer_id === user.id ? 'buyer' : order.seller_id === user.id ? 'seller' : 'mediator',
    messages,
    escrow,
    review,
    digital,
    createdAt: order.created_at
  }
}

export function listOrders(user: BazaarUser) {
  return bazaarDb()
    .prepare(
      `select o.id, o.status, o.amount_xmr, o.payment_mode, o.created_at, l.title
         from orders o join listings l on l.id = o.listing_id
        where o.buyer_id = ? or o.seller_id = ?
        order by o.created_at desc`
    )
    .all(user.id, user.id)
}

export function addMessage(user: BazaarUser, orderId: string, body: string, pgp: boolean) {
  const order = getOrder(user, orderId)
  if (!order) throw new Error('Order not found.')
  const text = body.trim()
  if (text.length < 1 || text.length > 8000) throw new Error('Message must be 1 to 8000 characters.')
  if (looksLikeSeed(text)) throw new Error('Do not paste a seed phrase or private key.')
  bazaarDb()
    .prepare('insert into messages (id, order_id, sender_id, body, pgp_armored, created_at) values (?, ?, ?, ?, ?, ?)')
    .run(newId('msg'), orderId, user.id, text, pgp ? 1 : 0, nowIso())
}

export async function verifyOrderPayment(user: BazaarUser, orderId: string, txid: string, proof: string) {
  const order = bazaarDb().prepare('select * from orders where id = ?').get(orderId) as
    | { id: string; buyer_id: string; status: string; amount_xmr: string; pay_address: string; listing_id: string }
    | undefined
  if (!order || order.buyer_id !== user.id) throw new Error('Only the buyer can submit a payment proof.')
  if (order.status !== 'pending_payment') return { paid: true, status: 'paid', reason: 'already confirmed', sandbox: sandboxEnabled() }

  const used = (id: string) => Boolean(bazaarDb().prepare('select id from orders where txid = ?').get(id))

  if (proof.trim() === SANDBOX_PROOF) {
    if (!sandboxEnabled()) {
      return { paid: false, status: 'invalid', reason: 'Sandbox proofs are disabled.', sandbox: false }
    }
    if (!validTxid(txid)) return { paid: false, status: 'invalid', reason: 'txid must be 64 hex characters.', sandbox: true }
    if (used(txid.toLowerCase())) return { paid: false, status: 'replay', reason: 'this txid was already used', sandbox: true }
    markPaid(order.id, order.listing_id, txid.toLowerCase(), true)
    return {
      paid: true,
      status: 'paid',
      reason: 'Sandbox / Demo Proof Verifier — not an on-chain check',
      sandbox: true,
      txid: txid.toLowerCase()
    }
  }

  const result = await verifyOnChain({
    txid,
    proof,
    address: order.pay_address,
    amount: order.amount_xmr,
    alreadyUsed: used
  })
  if (result.paid && result.txid) markPaid(order.id, order.listing_id, result.txid, false)
  return { ...result, sandbox: false }
}

export function markPaid(orderId: string, listingId: string, txid: string, sandbox: boolean) {
  const listing = bazaarDb().prepare('select delivery_type from listings where id = ?').get(listingId) as { delivery_type: string }
  const instant = listing.delivery_type === 'digital_instant'
  bazaarDb()
    .prepare(
      `update orders set status = ?, txid = ?, sandbox = ?, paid_at = ?, fulfilled_at = ? where id = ? and status = 'pending_payment'`
    )
    .run(instant ? 'fulfilled' : 'payment_verified', txid, sandbox ? 1 : 0, nowIso(), instant ? nowIso() : null, orderId)
}

export function advanceOrder(user: BazaarUser, orderId: string, action: 'fulfill' | 'complete' | 'dispute') {
  const order = bazaarDb().prepare('select * from orders where id = ?').get(orderId) as
    | { buyer_id: string; seller_id: string; status: string; listing_id: string }
    | undefined
  if (!order) throw new Error('Order not found.')
  if (action === 'fulfill') {
    if (order.seller_id !== user.id) throw new Error('Only the seller can mark an order fulfilled.')
    if (order.status !== 'payment_verified') throw new Error('Payment is not verified yet.')
    bazaarDb().prepare('update orders set status = ?, fulfilled_at = ? where id = ?').run('fulfilled', nowIso(), orderId)
  } else if (action === 'complete') {
    if (order.buyer_id !== user.id) throw new Error('Only the buyer can complete an order.')
    if (order.status !== 'fulfilled') throw new Error('The order is not fulfilled yet.')
    bazaarDb().prepare('update orders set status = ?, completed_at = ? where id = ?').run('completed', nowIso(), orderId)
    bazaarDb().prepare('update users set completed_trades = completed_trades + 1 where id = ?').run(order.seller_id)
  } else {
    if (order.buyer_id !== user.id && order.seller_id !== user.id) throw new Error('Only the buyer or seller can dispute.')
    if (order.status === 'completed') throw new Error('A completed order cannot be disputed here.')
    bazaarDb().prepare('update orders set status = ? where id = ?').run('disputed', orderId)
  }
}

export function addReview(user: BazaarUser, orderId: string, rating: number, body: string) {
  const order = bazaarDb().prepare('select * from orders where id = ?').get(orderId) as
    | { buyer_id: string; seller_id: string; listing_id: string; status: string }
    | undefined
  if (!order || order.buyer_id !== user.id) throw new Error('Only the buyer can review.')
  if (order.status !== 'completed') throw new Error('Reviews unlock after the order is completed.')
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error('Rating must be 1 to 5.')
  const text = body.trim()
  if (text.length < 4) throw new Error('Write a short review.')
  bazaarDb()
    .prepare('insert into reviews (id, order_id, listing_id, seller_id, buyer_id, rating, body, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(newId('rev'), orderId, order.listing_id, order.seller_id, user.id, rating, text, nowIso())
}

export function updateEscrow(user: BazaarUser, orderId: string, body: Record<string, unknown>) {
  const view = getOrder(user, orderId)
  if (!view || view.paymentMode !== 'escrow') throw new Error('This order is not in escrow.')
  const payload = String(body.payload ?? '')
  if (payload && looksLikeSeed(payload)) throw new Error('Escrow accepts multisig sync payloads only. Never paste a seed or spend key.')
  const role = view.role
  if (payload) {
    const column = role === 'buyer' ? 'buyer_payload' : role === 'seller' ? 'seller_payload' : 'mediator_payload'
    bazaarDb().prepare(`update escrow set ${column} = ?, updated_at = ? where order_id = ?`).run(payload, nowIso(), orderId)
  }
  if (body.signoff) {
    const column = role === 'buyer' ? 'buyer_signoff' : role === 'seller' ? 'seller_signoff' : 'mediator_signoff'
    bazaarDb().prepare(`update escrow set ${column} = 1, updated_at = ? where order_id = ?`).run(nowIso(), orderId)
  }
  if (typeof body.stage === 'string' && ['preparation', 'deposit', 'decision', 'payout'].includes(body.stage)) {
    bazaarDb().prepare('update escrow set stage = ?, updated_at = ? where order_id = ?').run(body.stage, nowIso(), orderId)
  }
  if (body.decision === 'release' || body.decision === 'refund') {
    if (role !== 'mediator' && role !== 'buyer') throw new Error('The buyer or mediator records the decision.')
    bazaarDb().prepare('update escrow set decision = ?, stage = ?, updated_at = ? where order_id = ?').run(String(body.decision), 'payout', nowIso(), orderId)
  }
}

export function sellerProfile(username: string) {
  const user = bazaarDb()
    .prepare('select id, username, bio, bonded, bond_xmr, completed_trades, pgp_fingerprint, pgp_public_key from users where username = ?')
    .get(username) as Record<string, string | number | null> | undefined
  if (!user) return null
  const listings = searchListings({}).filter(item => item.seller === username)
  const reviews = bazaarDb()
    .prepare(
      `select r.rating, r.body, r.created_at, u.username as buyer
         from reviews r join users u on u.id = r.buyer_id
        where r.seller_id = ? order by r.created_at desc`
    )
    .all(String(user.id))
  return { ...user, listings, reviews }
}

export function listMediators() {
  return bazaarDb()
    .prepare(
      `select m.id, m.display_name, m.blurb, m.fee_note, m.region, m.languages, u.username, u.pgp_fingerprint, u.completed_trades
         from mediators m join users u on u.id = m.user_id`
    )
    .all()
}

export function getSellerPay(userId: string) {
  let row = bazaarDb().prepare('select mode, webhook_secret, agent_url, min_confirmations from seller_pay where user_id = ?').get(userId) as
    | { mode: string; webhook_secret: string | null; agent_url: string | null; min_confirmations: number }
    | undefined
  if (!row) {
    const secret = newId('whsec')
    bazaarDb().prepare('insert into seller_pay (user_id, mode, webhook_secret) values (?, ?, ?)').run(userId, 'proof', secret)
    row = { mode: 'proof', webhook_secret: secret, agent_url: null, min_confirmations: 1 }
  } else if (!row.webhook_secret) {
    const secret = newId('whsec')
    bazaarDb().prepare('update seller_pay set webhook_secret = ? where user_id = ?').run(secret, userId)
    row.webhook_secret = secret
  }
  return row
}

export function saveSellerPay(userId: string, body: Record<string, unknown>) {
  getSellerPay(userId)
  const mode = body.mode === 'watch' ? 'watch' : 'proof'
  const agentUrl = String(body.agentUrl ?? '').trim()
  if (agentUrl) assertAgentUrl(agentUrl)
  const token = String(body.agentToken ?? '').trim()
  bazaarDb()
    .prepare('update seller_pay set mode = ?, agent_url = ?, agent_token = coalesce(nullif(?, \'\'), agent_token) where user_id = ?')
    .run(mode, agentUrl || null, token, userId)
  return getSellerPay(userId)
}
