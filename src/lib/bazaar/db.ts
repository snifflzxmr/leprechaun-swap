import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { seedIfEmpty } from './seed'

const cache = globalThis as unknown as { bazaarDb?: DatabaseSync }

function dbPath(): string {
  const configured = process.env.BAZAAR_DB_PATH?.trim()
  if (configured) return configured
  if (process.env.VERCEL) return '/tmp/leprechaun-bazaar.sqlite'
  return join(process.cwd(), '.data', 'bazaar.sqlite')
}

export function bazaarDb(): DatabaseSync {
  if (cache.bazaarDb) return cache.bazaarDb
  const path = dbPath()
  mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('pragma foreign_keys = on')
  db.exec('pragma journal_mode = wal')
  migrate(db)
  seedIfEmpty(db)
  cache.bazaarDb = db
  return db
}

function migrate(db: DatabaseSync) {
  db.exec(`
    create table if not exists users (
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
    );
    create table if not exists sessions (
      id text primary key,
      user_id text not null references users(id),
      token_hash text not null unique,
      expires_at text not null
    );
    create table if not exists mediators (
      id text primary key,
      user_id text not null references users(id),
      display_name text not null,
      blurb text not null,
      fee_note text not null,
      region text not null,
      languages text not null
    );
    create table if not exists listings (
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
      created_at text not null
    );
    create table if not exists bids (
      id text primary key,
      listing_id text not null references listings(id),
      bidder_id text not null references users(id),
      amount_xmr text not null,
      created_at text not null
    );
    create table if not exists orders (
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
      completed_at text
    );
    create table if not exists messages (
      id text primary key,
      order_id text not null references orders(id),
      sender_id text not null references users(id),
      body text not null,
      pgp_armored integer not null default 0,
      created_at text not null
    );
    create table if not exists reviews (
      id text primary key,
      order_id text not null unique references orders(id),
      listing_id text not null references listings(id),
      seller_id text not null references users(id),
      buyer_id text not null references users(id),
      rating integer not null,
      body text not null,
      created_at text not null
    );
    create table if not exists escrow (
      order_id text primary key references orders(id),
      stage text not null default 'preparation',
      buyer_payload text not null default '',
      seller_payload text not null default '',
      mediator_payload text not null default '',
      buyer_signoff integer not null default 0,
      seller_signoff integer not null default 0,
      mediator_signoff integer not null default 0,
      decision text,
      updated_at text not null
    );
    create table if not exists seller_pay (
      user_id text primary key references users(id),
      mode text not null default 'proof',
      webhook_secret text,
      agent_url text,
      agent_token text,
      min_confirmations integer not null default 1
    );
    create table if not exists app_kv (
      key text primary key,
      value text not null
    );
  `)
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`
}
