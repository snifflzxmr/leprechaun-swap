import { randomBytes } from 'node:crypto'
import type { BazaarStore } from './db'

/** Exact ids written by the retired demo seeder. Real signups use usr_/lst_/med_/ord_/rev_ plus a uuid fragment. */
export const SEED_USER_IDS = [
  'usr_buyer',
  'usr_seller',
  'usr_mediator',
  'usr_oak',
  'usr_night',
  'usr_cairn',
  'usr_signal',
  'usr_moss',
  'usr_north',
  'usr_quiet'
] as const

export const SEED_USERNAMES = [
  'demo_buyer',
  'demo_seller',
  'demo_mediator',
  'oak_privacy',
  'nightferry',
  'cairn_guides',
  'signal_forge',
  'moss_relay',
  'northfen',
  'quiet_ledger'
] as const

export const SEED_LISTING_IDS = [
  'lst_faraday',
  'lst_laptop',
  'lst_node',
  'lst_design',
  'lst_guide',
  'lst_sheet',
  'lst_react',
  'lst_writer',
  'lst_hw',
  'lst_poster',
  'lst_desk',
  'lst_bike',
  'lst_vps'
] as const

export const SEED_MEDIATOR_IDS = ['med_demo', 'med_north', 'med_quiet'] as const
export const SEED_ORDER_IDS = ['ord_seed_review'] as const
export const SEED_REVIEW_IDS = ['rev_seed'] as const
export const SEED_CREATED_AT = '2026-12-01T12:00:00.000Z'

const SEED_USER_ID_SET = new Set<string>(SEED_USER_IDS)
const SEED_USERNAME_SET = new Set<string>(SEED_USERNAMES)

type IdRow = { id: string }

async function collectIds(store: BazaarStore, sql: string, params: Array<string | number | null> = []): Promise<string[]> {
  const rows = await store.all<IdRow>(sql, params)
  return rows.map(row => row.id)
}

function addAll(target: Set<string>, ids: Iterable<string>) {
  for (const id of ids) target.add(id)
}

async function deleteOrders(store: BazaarStore, ids: Iterable<string>) {
  for (const id of ids) await store.run('delete from orders where id = ?', [id])
}

async function deleteListings(store: BazaarStore, ids: Iterable<string>) {
  for (const id of ids) await store.run('delete from listings where id = ?', [id])
}

async function deleteMediators(store: BazaarStore, ids: Iterable<string>) {
  for (const id of ids) await store.run('delete from mediators where id = ?', [id])
}

function isRetiredSeedUser(row: { id: string; username: string; created_at: string }): boolean {
  if (SEED_USER_ID_SET.has(row.id)) return true
  return SEED_USERNAME_SET.has(row.username) && row.created_at === SEED_CREATED_AT
}

async function leftoverPhotoTestUsers(store: BazaarStore): Promise<string[]> {
  const rows = await store.all<{ id: string; username: string }>('select id, username from users where username like ?', ['qaphoto_pr92_%'])
  const ids: string[] = []
  for (const row of rows) {
    if (!row.username.startsWith('qaphoto_pr92_')) continue
    const listings = await store.get<{ n: number | string }>('select count(*) as n from listings where seller_id = ?', [row.id])
    if (Number(listings?.n ?? 0) === 0) ids.push(row.id)
  }
  return ids
}

/**
 * Remove previously seeded demo records. Scoped to hardcoded seed ids/usernames
 * and leftover qaphoto_pr92_* accounts that own no listings. Real users, listings,
 * and categories are left untouched. Safe to run on every startup.
 */
export async function purgeSeededDemoData(store: BazaarStore) {
  const users = await store.all<{ id: string; username: string; created_at: string }>('select id, username, created_at from users')
  const demoUserIds = new Set<string>()
  for (const user of users) {
    if (isRetiredSeedUser(user)) demoUserIds.add(user.id)
  }
  addAll(demoUserIds, await leftoverPhotoTestUsers(store))

  const listingIds = new Set<string>()
  for (const id of SEED_LISTING_IDS) {
    const row = await store.get<IdRow>('select id from listings where id = ?', [id])
    if (row) listingIds.add(row.id)
  }
  for (const userId of demoUserIds) {
    addAll(listingIds, await collectIds(store, 'select id from listings where seller_id = ?', [userId]))
  }

  const mediatorIds = new Set<string>()
  for (const id of SEED_MEDIATOR_IDS) {
    const row = await store.get<IdRow>('select id from mediators where id = ?', [id])
    if (row) mediatorIds.add(row.id)
  }
  for (const userId of demoUserIds) {
    addAll(mediatorIds, await collectIds(store, 'select id from mediators where user_id = ?', [userId]))
  }

  const orderIds = new Set<string>(SEED_ORDER_IDS)
  for (const listingId of listingIds) {
    addAll(orderIds, await collectIds(store, 'select id from orders where listing_id = ?', [listingId]))
  }
  for (const userId of demoUserIds) {
    addAll(orderIds, await collectIds(store, 'select id from orders where buyer_id = ? or seller_id = ?', [userId, userId]))
  }
  for (const mediatorId of mediatorIds) {
    addAll(orderIds, await collectIds(store, 'select id from orders where mediator_id = ?', [mediatorId]))
  }

  const existingOrders = new Set<string>()
  for (const orderId of orderIds) {
    const row = await store.get<IdRow>('select id from orders where id = ?', [orderId])
    if (row) existingOrders.add(row.id)
  }

  for (const orderId of existingOrders) {
    await store.run('delete from messages where order_id = ?', [orderId])
    await store.run('delete from reviews where order_id = ?', [orderId])
    await store.run('delete from escrow where order_id = ?', [orderId])
    await store.run('delete from webhook_logs where order_id = ?', [orderId])
  }
  for (const reviewId of SEED_REVIEW_IDS) {
    await store.run('delete from reviews where id = ?', [reviewId])
  }
  for (const listingId of listingIds) {
    await store.run('delete from reviews where listing_id = ?', [listingId])
    await store.run('delete from bids where listing_id = ?', [listingId])
  }
  for (const userId of demoUserIds) {
    await store.run('delete from messages where sender_id = ?', [userId])
    await store.run('delete from reviews where buyer_id = ? or seller_id = ?', [userId, userId])
    await store.run('delete from bids where bidder_id = ?', [userId])
  }

  await deleteOrders(store, existingOrders)
  await deleteListings(store, listingIds)
  await deleteMediators(store, mediatorIds)

  for (const userId of demoUserIds) {
    await store.run('delete from sessions where user_id = ?', [userId])
    await store.run('delete from seller_pay where user_id = ?', [userId])
    await store.run('delete from users where id = ?', [userId])
  }

  await store.run('delete from app_kv where key = ?', ['bazaar_seed'])
}

export const SNIFFLZ_MEDIATOR_FLAG = 'snifflz_mediator_registered'
export const SNIFFLZ_MEDIATOR_ID = 'med_snifflz'
export const SNIFFLZ_USERNAME = 'snifflz'

/**
 * One-time auto-register of the existing `snifflz` account as a mediator.
 * Never creates a user. After the flag is stored, a later unregister is left alone.
 */
export async function ensureSnifflzMediator(store: BazaarStore) {
  const flagged = await store.get<{ value: string }>('select value from app_kv where key = ?', [SNIFFLZ_MEDIATOR_FLAG])
  if (flagged) return

  const user = await store.get<{ id: string }>('select id from users where username = ?', [SNIFFLZ_USERNAME])
  if (!user) return

  const existing = await store.get<{ id: string }>('select id from mediators where user_id = ?', [user.id])
  if (!existing) {
    await store.run(
      `insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages, active)
       values (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        SNIFFLZ_MEDIATOR_ID,
        user.id,
        'snifflz',
        'Independent 2-of-3 Monero multisig escrow mediator on Leprechaun Bazaar.',
        '1% dispute fee',
        'US',
        'English'
      ]
    )
  }

  if (store.kind === 'postgres') {
    await store.run(`insert into app_kv (key, value) values (?, ?) on conflict (key) do nothing`, [SNIFFLZ_MEDIATOR_FLAG, '1'])
  } else {
    await store.run(`insert or ignore into app_kv (key, value) values (?, ?)`, [SNIFFLZ_MEDIATOR_FLAG, '1'])
  }
}

export const SNIFFLZ_PGP_FINGERPRINT = '8427E134CA86E71C6ACC5DCAF6B5BDEFCF72C42F'
export const SNIFFLZ_PGP_PUBLIC_KEY = `-----BEGIN PGP PUBLIC KEY BLOCK-----
Comment: PGPony - PGPony.app

xjMEapDvEBYJKwYBBAHaRw8BAQdAvNZXMPeCmqB661Zm2Pfa12kKTyVVPKZ9Lf1L
KkFTHyHNJ3NuaWZmbHogPHNuaWZmbHouY2VkYXIyNTJAcGFzc21haWwubmV0PsKI
BBMWCAAwBYJqkO8QAhsDBAsJCAcEFQgJChYhBIQn4TTKhuccasxdyva1ve/PcsQv
BQkDww/AAAoJEPa1ve/PcsQv3nYA/2LIlKww/FYluhfgExOVClD8k3KCZ00bDEpO
3B+PT1MWAP40PXgVfLfOQQag59fORzhY39RIlKvFVh4mQTOHyYLoBs44BGqQ7xAS
CisGAQQBl1UBBQEBB0BuCme/eV3iu7WW/Jmokhr/LHXT9fp86W7ZI5cfv1kBVQMB
CAfCYQQYFggACQWCapDvEAIbDAAKCRD2tb3vz3LEL/voAQDT92MQqq6mtkbrC0Zg
bsCcU8s9Oayw4PJ+tVMVLO22wwD/XCNws4p/8TTGx+k5OM4H/5X4aEp2vP4DeIw4
z0tsHgY=
=GAfK
-----END PGP PUBLIC KEY BLOCK-----`

/**
 * One-time link of the verified PGP public key to the existing `snifflz` account.
 * Never creates a user, never overwrites an already linked fingerprint, and
 * never writes the key if another account already holds it.
 */
export async function ensureSnifflzPgpKey(store: BazaarStore) {
  await store.run(
    `update users
        set pgp_public_key = ?, pgp_fingerprint = ?
      where lower(username) = ?
        and pgp_fingerprint is null
        and not exists (
          select 1 from users as taken where taken.pgp_fingerprint = ?
        )`,
    [SNIFFLZ_PGP_PUBLIC_KEY, SNIFFLZ_PGP_FINGERPRINT, SNIFFLZ_USERNAME, SNIFFLZ_PGP_FINGERPRINT]
  )
}

/** Fill empty or leftover placeholder webhook secrets for remaining real sellers. */
export async function rotateMissingWebhookSecrets(store: BazaarStore) {
  const secrets = await store.all<{ user_id: string; webhook_secret: string | null }>('select user_id, webhook_secret from seller_pay')
  for (const row of secrets) {
    if (!row.webhook_secret || row.webhook_secret.startsWith('demo-webhook-')) {
      await store.run('update seller_pay set webhook_secret = ? where user_id = ?', [randomBytes(32).toString('hex'), row.user_id])
    }
  }
}
