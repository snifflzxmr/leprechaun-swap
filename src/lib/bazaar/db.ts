import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { neon, type NeonQueryFunction } from '@neondatabase/serverless'
import { ensureSnifflzMediator, ensureSnifflzPgpKey, purgeSeededDemoData, rotateMissingWebhookSecrets } from './cleanup'

export type SqlParam = string | number | null

export type BazaarStore = {
  kind: 'postgres' | 'sqlite'
  get<T>(sql: string, params?: SqlParam[]): Promise<T | undefined>
  all<T>(sql: string, params?: SqlParam[]): Promise<T[]>
  run(sql: string, params?: SqlParam[]): Promise<void>
}

export const BAZAAR_SCHEMA = [
  `create table if not exists users (
      id text primary key,
      username text not null unique,
      password_hash text not null,
      pgp_public_key text,
      pgp_fingerprint text,
      xmr_address text,
      bio text not null default '',
      bonded integer not null default 0,
      bond_xmr text not null default '0',
      completed_trades integer not null default 0,
      created_at text not null
    )`,
  `create table if not exists sessions (
      id text primary key,
      user_id text not null references users(id),
      token_hash text not null unique,
      expires_at text not null
    )`,
  `create table if not exists mediators (
      id text primary key,
      user_id text not null references users(id),
      display_name text not null,
      blurb text not null,
      fee_note text not null,
      region text not null,
      languages text not null,
      active integer not null default 1
    )`,
  `create table if not exists listings (
      id text primary key,
      seller_id text not null references users(id),
      title text not null,
      summary text not null,
      description text not null,
      category text not null,
      delivery_type text not null,
      price_xmr text not null,
      payment_direct integer not null default 1,
      payment_escrow integer not null default 0,
      xmr_address text not null,
      status text not null default 'active',
      auction_ends_at text,
      digital_content text,
      ships_from text,
      image_data text,
      images_json text,
      stock integer not null default 1,
      created_at text not null
    )`,
  `create table if not exists bids (
      id text primary key,
      listing_id text not null references listings(id),
      bidder_id text not null references users(id),
      amount_xmr text not null,
      created_at text not null
    )`,
  `create table if not exists orders (
      id text primary key,
      listing_id text not null references listings(id),
      buyer_id text not null references users(id),
      seller_id text not null references users(id),
      mediator_id text references mediators(id),
      payment_mode text not null,
      status text not null,
      amount_xmr text not null,
      pay_address text not null,
      txid text unique,
      sandbox integer not null default 0,
      created_at text not null,
      paid_at text,
      fulfilled_at text,
      completed_at text,
      shipping_note text
    )`,
  `create table if not exists messages (
      id text primary key,
      order_id text not null references orders(id),
      sender_id text not null references users(id),
      body text not null,
      pgp_armored integer not null default 0,
      created_at text not null
    )`,
  `create table if not exists reviews (
      id text primary key,
      order_id text not null unique references orders(id),
      listing_id text not null references listings(id),
      seller_id text not null references users(id),
      buyer_id text not null references users(id),
      rating integer not null,
      body text not null,
      created_at text not null
    )`,
  `create table if not exists escrow (
      order_id text primary key references orders(id),
      stage text not null default 'preparation',
      buyer_payload text not null default '',
      seller_payload text not null default '',
      mediator_payload text not null default '',
      buyer_signoff integer not null default 0,
      seller_signoff integer not null default 0,
      mediator_signoff integer not null default 0,
      decision text,
      multisig_address text,
      updated_at text not null
    )`,
  `create table if not exists seller_pay (
      user_id text primary key references users(id),
      mode text not null default 'proof',
      webhook_secret text,
      agent_url text,
      agent_token text,
      min_confirmations integer not null default 1
    )`,
  `create table if not exists webhook_logs (
      id text primary key,
      order_id text,
      event text,
      txid text,
      accepted integer not null,
      reason text,
      created_at text not null
    )`,
  `create table if not exists app_kv (
      key text primary key,
      value text not null
    )`,
  `create table if not exists bazaar_categories (
      id text primary key,
      slug text not null unique,
      name text not null,
      name_key text not null unique,
      is_default integer not null default 0,
      created_by text,
      created_at text not null
    )`,
  `create table if not exists pgp_challenges (
      id text primary key,
      purpose text not null,
      username text,
      user_id text,
      fingerprint text not null,
      public_key text not null,
      password_hash text,
      code_hash text not null,
      challenge text not null,
      expires_at text not null,
      consumed_at text,
      created_at text not null
    )`,
  `create table if not exists direct_messages (
      id text primary key,
      sender_id text not null references users(id),
      recipient_id text not null references users(id),
      ciphertext text not null,
      sender_fingerprint text,
      recipient_fingerprint text,
      listing_id text,
      created_at text not null,
      read_at text
    )`,
  `create table if not exists bazaar_chat_messages (
      id text primary key,
      user_id text not null references users(id),
      body text not null,
      created_at text not null
    )`,
  `create table if not exists bazaar_reviews (
      id text primary key,
      order_id text not null unique,
      listing_id text not null,
      seller_username text not null,
      buyer_username text not null,
      rating integer not null,
      comment text not null default '',
      created_at text not null
    )`,
  `create table if not exists bazaar_notifications (
      id text primary key,
      username text not null,
      type text not null,
      title text not null,
      body text not null,
      href text not null,
      is_read integer not null default 0,
      created_at text not null
    )`,
  `create table if not exists bazaar_offers (
      id text primary key,
      listing_id text not null,
      buyer_username text not null,
      seller_username text not null,
      quantity integer not null,
      offered_xmr text not null,
      note text not null default '',
      status text not null,
      created_at text not null,
      updated_at text not null
    )`,
  `create table if not exists bazaar_watchlist (
      username text not null,
      listing_id text not null,
      created_at text not null,
      primary key (username, listing_id)
    )`,
  `create table if not exists bazaar_follows (
      follower_username text not null,
      seller_username text not null,
      created_at text not null,
      primary key (follower_username, seller_username)
    )`
]

const DEFAULT_CATEGORIES = [
  ['cat_products', 'products', 'Products'],
  ['cat_services', 'services', 'Services'],
  ['cat_digital', 'digital', 'Digital Downloads'],
  ['cat_jobs', 'jobs', 'Jobs / Hire'],
  ['cat_auctions', 'auctions', 'Auctions'],
  ['cat_local', 'local', 'Local / Rentals']
] as const

const cache = globalThis as unknown as {
  bazaarNeon?: { url: string; sql: NeonQueryFunction<false, false> }
  bazaarStore?: Promise<BazaarStore>
  bazaarSqlite?: DatabaseSync
}

export function postgresUrl(): string {
  return process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || ''
}

export function bazaarStoreKind(): 'postgres' | 'sqlite' {
  return postgresUrl() ? 'postgres' : 'sqlite'
}

/** Lazy Neon client. Returns null when no Postgres URL is configured. */
export function getDb(): NeonQueryFunction<false, false> | null {
  const url = postgresUrl()
  if (!url) return null
  if (!cache.bazaarNeon || cache.bazaarNeon.url !== url) {
    cache.bazaarNeon = { url, sql: neon(url) }
  }
  return cache.bazaarNeon.sql
}

function dbPath(): string {
  const configured = process.env.BAZAAR_DB_PATH?.trim()
  if (configured) return configured
  if (process.env.VERCEL) return '/tmp/leprechaun-bazaar.sqlite'
  return join(process.cwd(), '.data', 'bazaar.sqlite')
}

function toPostgres(sql: string): string {
  let index = 0
  return sql.replace(/\?/g, () => `$${++index}`)
}

function sqliteStore(db: DatabaseSync): BazaarStore {
  return {
    kind: 'sqlite',
    async get<T>(sql: string, params: SqlParam[] = []) {
      return db.prepare(sql).get(...params) as T | undefined
    },
    async all<T>(sql: string, params: SqlParam[] = []) {
      return db.prepare(sql).all(...params) as T[]
    },
    async run(sql: string, params: SqlParam[] = []) {
      db.prepare(sql).run(...params)
    }
  }
}

function postgresStore(sql: NeonQueryFunction<false, false>): BazaarStore {
  return {
    kind: 'postgres',
    async get<T>(query: string, params: SqlParam[] = []) {
      const rows = (await sql.query(toPostgres(query), params)) as T[]
      return rows[0]
    },
    async all<T>(query: string, params: SqlParam[] = []) {
      return (await sql.query(toPostgres(query), params)) as T[]
    },
    async run(query: string, params: SqlParam[] = []) {
      await sql.query(toPostgres(query), params)
    }
  }
}

async function tableColumns(
  store: BazaarStore,
  table: 'listings' | 'escrow' | 'mediators' | 'orders' | 'users'
): Promise<Set<string>> {
  if (store.kind === 'sqlite') {
    const rows = await store.all<{ name: string }>(`pragma table_info(${table})`)
    return new Set(rows.map(row => row.name))
  }
  const rows = await store.all<{ column_name: string }>(
    `select column_name from information_schema.columns where table_schema = 'public' and table_name = ?`,
    [table]
  )
  return new Set(rows.map(row => row.column_name))
}

async function migrateStore(store: BazaarStore) {
  const columns = await tableColumns(store, 'listings')
  if (!columns.has('image_data')) await store.run('alter table listings add column image_data text')
  if (store.kind === 'postgres') {
    await store.run('alter table listings add column if not exists images_json text')
  } else if (!columns.has('images_json')) {
    await store.run('alter table listings add column images_json text')
  }
  if (!columns.has('stock')) await store.run('alter table listings add column stock integer not null default 1')
  const escrowColumns = await tableColumns(store, 'escrow')
  if (store.kind === 'postgres') {
    await store.run('alter table escrow add column if not exists multisig_address text')
  } else if (!escrowColumns.has('multisig_address')) {
    await store.run('alter table escrow add column multisig_address text')
  }
  const mediatorColumns = await tableColumns(store, 'mediators')
  if (store.kind === 'postgres') {
    await store.run('alter table mediators add column if not exists active integer not null default 1')
  } else if (!mediatorColumns.has('active')) {
    await store.run('alter table mediators add column active integer not null default 1')
  }
  const orderColumns = await tableColumns(store, 'orders')
  if (store.kind === 'postgres') {
    await store.run('alter table orders add column if not exists shipping_note text')
  } else if (!orderColumns.has('shipping_note')) {
    await store.run('alter table orders add column shipping_note text')
  }
  const userColumns = await tableColumns(store, 'users')
  if (store.kind === 'postgres') {
    await store.run('alter table users add column if not exists avatar_url text')
    await store.run('alter table users add column if not exists is_banned boolean not null default false')
    await store.run('alter table users add column if not exists is_muted boolean not null default false')
    await store.run('alter table users add column if not exists ban_reason text')
    await store.run('alter table users add column if not exists banner_url text')
    await store.run('alter table users add column if not exists shipping_policy text')
    await store.run('alter table users add column if not exists pgp_identity_proof text')
    await store.run('alter table listings add column if not exists hidden_by_admin boolean not null default false')
    await store.run('alter table orders add column if not exists quantity integer not null default 1')
  } else {
    if (!userColumns.has('avatar_url')) await store.run('alter table users add column avatar_url text')
    if (!userColumns.has('is_banned')) await store.run('alter table users add column is_banned integer not null default 0')
    if (!userColumns.has('is_muted')) await store.run('alter table users add column is_muted integer not null default 0')
    if (!userColumns.has('ban_reason')) await store.run('alter table users add column ban_reason text')
    if (!userColumns.has('banner_url')) await store.run('alter table users add column banner_url text')
    if (!userColumns.has('shipping_policy')) await store.run('alter table users add column shipping_policy text')
    if (!userColumns.has('pgp_identity_proof')) await store.run('alter table users add column pgp_identity_proof text')
    const listingColumns = await tableColumns(store, 'listings')
    if (!listingColumns.has('hidden_by_admin')) await store.run('alter table listings add column hidden_by_admin integer not null default 0')
    if (!orderColumns.has('quantity')) await store.run('alter table orders add column quantity integer not null default 1')
  }
  await store.run('create unique index if not exists mediators_user_id_uidx on mediators(user_id)')
  await store.run(
    `create unique index if not exists users_pgp_fingerprint_uidx on users(pgp_fingerprint) where pgp_fingerprint is not null and pgp_fingerprint <> ''`
  )
  await store.run('create index if not exists pgp_challenges_expires_idx on pgp_challenges(expires_at)')
  await store.run('create index if not exists direct_messages_sender_idx on direct_messages(sender_id, created_at)')
  await store.run('create index if not exists direct_messages_recipient_idx on direct_messages(recipient_id, created_at)')
  await store.run('create index if not exists bazaar_chat_messages_created_idx on bazaar_chat_messages(created_at)')
  await store.run('create index if not exists bazaar_reviews_seller_idx on bazaar_reviews(seller_username, created_at)')
  await store.run('create index if not exists bazaar_notifications_user_idx on bazaar_notifications(username, created_at)')
  await store.run('create index if not exists bazaar_offers_buyer_idx on bazaar_offers(buyer_username, created_at)')
  await store.run('create index if not exists bazaar_offers_seller_idx on bazaar_offers(seller_username, created_at)')
  await store.run('create index if not exists bazaar_watchlist_user_idx on bazaar_watchlist(username, created_at)')
  await store.run('create index if not exists bazaar_follows_seller_idx on bazaar_follows(seller_username)')
  await backfillBazaarReviews(store)
  const created = nowIso()
  for (const [id, slug, name] of DEFAULT_CATEGORIES) {
    if (store.kind === 'postgres') {
      await store.run(
        `insert into bazaar_categories (id, slug, name, name_key, is_default, created_at)
         values (?, ?, ?, ?, 1, ?) on conflict (slug) do nothing`,
        [id, slug, name, name.toLowerCase(), created]
      )
    } else {
      await store.run(
        `insert or ignore into bazaar_categories (id, slug, name, name_key, is_default, created_at)
         values (?, ?, ?, ?, 1, ?)`,
        [id, slug, name, name.toLowerCase(), created]
      )
    }
  }
}

async function backfillBazaarReviews(store: BazaarStore) {
  const rows = await store.all<{
    id: string
    order_id: string
    listing_id: string
    seller_username: string
    buyer_username: string
    rating: number
    body: string
    created_at: string
  }>(
    `select r.id, r.order_id, r.listing_id, s.username as seller_username, b.username as buyer_username, r.rating, r.body, r.created_at
       from reviews r
       join users s on s.id = r.seller_id
       join users b on b.id = r.buyer_id
      where not exists (select 1 from bazaar_reviews br where br.order_id = r.order_id)`
  )
  for (const row of rows) {
    const comment = String(row.body ?? '').slice(0, 500)
    if (store.kind === 'postgres') {
      await store.run(
        `insert into bazaar_reviews (id, order_id, listing_id, seller_username, buyer_username, rating, comment, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?) on conflict (order_id) do nothing`,
        [row.id, row.order_id, row.listing_id, row.seller_username, row.buyer_username, Number(row.rating), comment, row.created_at]
      )
    } else {
      await store.run(
        `insert or ignore into bazaar_reviews (id, order_id, listing_id, seller_username, buyer_username, rating, comment, created_at)
         values (?, ?, ?, ?, ?, ?, ?, ?)`,
        [row.id, row.order_id, row.listing_id, row.seller_username, row.buyer_username, Number(row.rating), comment, row.created_at]
      )
    }
  }
}

async function openStore(): Promise<BazaarStore> {
  const sql = getDb()
  if (sql) {
    const store = postgresStore(sql)
    for (const statement of BAZAAR_SCHEMA) await store.run(statement)
    await migrateStore(store)
    await purgeSeededDemoData(store)
    await rotateMissingWebhookSecrets(store)
    await ensureSnifflzMediator(store)
    await ensureSnifflzPgpKey(store)
    return store
  }

  if (!cache.bazaarSqlite) {
    const path = dbPath()
    mkdirSync(dirname(path), { recursive: true })
    const db = new DatabaseSync(path)
    db.exec('pragma foreign_keys = on')
    db.exec('pragma journal_mode = wal')
    for (const statement of BAZAAR_SCHEMA) db.exec(statement)
    cache.bazaarSqlite = db
  }
  const store = sqliteStore(cache.bazaarSqlite)
  await migrateStore(store)
  await purgeSeededDemoData(store)
  await rotateMissingWebhookSecrets(store)
  await ensureSnifflzMediator(store)
  await ensureSnifflzPgpKey(store)
  return store
}

export function bazaarStore(): Promise<BazaarStore> {
  cache.bazaarStore ??= openStore().catch(error => {
    cache.bazaarStore = undefined
    throw error
  })
  return cache.bazaarStore
}

export async function sqlGet<T>(sql: string, params: SqlParam[] = []): Promise<T | undefined> {
  return (await bazaarStore()).get<T>(sql, params)
}

export async function sqlAll<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
  return (await bazaarStore()).all<T>(sql, params)
}

export async function sqlRun(sql: string, params: SqlParam[] = []): Promise<void> {
  await (await bazaarStore()).run(sql, params)
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`
}
