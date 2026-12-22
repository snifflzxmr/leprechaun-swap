import assert from 'node:assert/strict'
import test from 'node:test'
import { unlinkSync } from 'node:fs'
import { hashPassword } from '../src/lib/bazaar/auth.ts'
import { TEST_XMR_ADDRESS } from './bazaar-fixtures.ts'

const dbPath = `/tmp/bazaar-cleanup-${process.pid}.sqlite`

function resetDbFiles() {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      unlinkSync(`${dbPath}${suffix}`)
    } catch {
      // Fresh file for this process.
    }
  }
}

test('startup cleanup removes seeded demo rows and keeps real accounts', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  delete process.env.DATABASE_URL
  delete process.env.POSTGRES_URL
  process.env.BAZAAR_DB_PATH = dbPath
  resetDbFiles()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const cleanup = await import('../src/lib/bazaar/cleanup.ts')
    const store = await db.bazaarStore()
    const password = hashPassword('fixture-pass-1')
    const created = '2026-12-20T12:00:00.000Z'

    await db.sqlRun(
      `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, xmr_address, bio, bonded, bond_xmr, completed_trades, created_at)
       values (?, ?, ?, null, null, ?, '', 0, '0', 0, ?)`,
      ['usr_oak', 'oak_privacy', password, TEST_XMR_ADDRESS, cleanup.SEED_CREATED_AT]
    )
    await db.sqlRun(
      `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, xmr_address, bio, bonded, bond_xmr, completed_trades, created_at)
       values (?, ?, ?, null, null, ?, '', 0, '0', 0, ?)`,
      ['usr_buyer', 'demo_buyer', password, TEST_XMR_ADDRESS, cleanup.SEED_CREATED_AT]
    )
    await db.sqlRun(
      `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, xmr_address, bio, bonded, bond_xmr, completed_trades, created_at)
       values (?, ?, ?, null, null, ?, 'Real seller', 0, '0', 0, ?)`,
      ['usr_realseller0001', 'snifflz', password, TEST_XMR_ADDRESS, created]
    )
    await db.sqlRun(
      `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, xmr_address, bio, bonded, bond_xmr, completed_trades, created_at)
       values (?, ?, ?, null, null, ?, '', 0, '0', 0, ?)`,
      ['usr_qaphotoempty01', 'qaphoto_pr92_empty', password, TEST_XMR_ADDRESS, created]
    )
    await db.sqlRun(
      `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, xmr_address, bio, bonded, bond_xmr, completed_trades, created_at)
       values (?, ?, ?, null, null, ?, '', 0, '0', 0, ?)`,
      ['usr_qaphotokeep001', 'qaphoto_pr92_keep', password, TEST_XMR_ADDRESS, created]
    )
    await db.sqlRun(
      `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, xmr_address, bio, bonded, bond_xmr, completed_trades, created_at)
       values (?, ?, ?, null, null, ?, '', 0, '0', 0, ?)`,
      ['usr_laterdemo00001', 'demo_seller', password, TEST_XMR_ADDRESS, created]
    )

    await db.sqlRun(
      `insert into listings (id, seller_id, title, summary, description, category, delivery_type, price_xmr, payment_direct, payment_escrow, xmr_address, status, created_at)
       values (?, ?, ?, ?, ?, 'products', 'physical', '0.42', 1, 1, ?, 'active', ?)`,
      [
        'lst_faraday',
        'usr_oak',
        'Faraday pouch kit',
        'Phone and laptop sleeves that block radios.',
        'Retired demo listing that cleanup must delete.',
        TEST_XMR_ADDRESS,
        cleanup.SEED_CREATED_AT
      ]
    )
    await db.sqlRun(
      `insert into listings (id, seller_id, title, summary, description, category, delivery_type, price_xmr, payment_direct, payment_escrow, xmr_address, status, created_at)
       values (?, ?, ?, ?, ?, 'products', 'physical', '1.10', 1, 0, ?, 'active', ?)`,
      [
        'lst_realkookaburra1',
        'usr_realseller0001',
        'Silver Australian Kookaburra 2017 MS69 PL',
        'Real listing that cleanup must keep.',
        'A real seller listing used to prove cleanup never deletes live inventory.',
        TEST_XMR_ADDRESS,
        created
      ]
    )
    await db.sqlRun(
      `insert into listings (id, seller_id, title, summary, description, category, delivery_type, price_xmr, payment_direct, payment_escrow, xmr_address, status, created_at)
       values (?, ?, ?, ?, ?, 'products', 'physical', '0.20', 1, 0, ?, 'active', ?)`,
      [
        'lst_qaphotokeep001',
        'usr_qaphotokeep001',
        'Photo test listing',
        'Owned by a leftover photo test account.',
        'This leftover photo-test user still has a listing, so cleanup must leave the account in place.',
        TEST_XMR_ADDRESS,
        created
      ]
    )

    await db.sqlRun(
      `insert into orders (id, listing_id, buyer_id, seller_id, payment_mode, status, amount_xmr, pay_address, txid, sandbox, created_at)
       values (?, ?, ?, ?, 'direct', 'completed', '0.42', ?, ?, 1, ?)`,
      ['ord_seed_review', 'lst_faraday', 'usr_buyer', 'usr_oak', TEST_XMR_ADDRESS, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', cleanup.SEED_CREATED_AT]
    )
    await db.sqlRun(
      'insert into reviews (id, order_id, listing_id, seller_id, buyer_id, rating, body, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)',
      ['rev_seed', 'ord_seed_review', 'lst_faraday', 'usr_oak', 'usr_buyer', 5, 'Seeded review.', cleanup.SEED_CREATED_AT]
    )
    await db.sqlRun(
      'insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages) values (?, ?, ?, ?, ?, ?, ?)',
      ['med_demo', 'usr_oak', 'Cairn Desk', 'Retired demo mediator.', '1%', 'Remote', 'English']
    )
    await db.sqlRun('insert into app_kv (key, value) values (?, ?)', ['bazaar_seed', '1'])

    await cleanup.purgeSeededDemoData(store)
    await cleanup.purgeSeededDemoData(store)

    assert.equal(await db.sqlGet('select id from users where id = ?', ['usr_oak']), undefined)
    assert.equal(await db.sqlGet('select id from users where username = ?', ['demo_buyer']), undefined)
    assert.equal(await db.sqlGet('select id from users where username = ?', ['qaphoto_pr92_empty']), undefined)
    assert.equal((await db.sqlGet<{ username: string }>('select username from users where username = ?', ['snifflz']))?.username, 'snifflz')
    assert.equal((await db.sqlGet<{ username: string }>('select username from users where username = ?', ['qaphoto_pr92_keep']))?.username, 'qaphoto_pr92_keep')
    assert.equal((await db.sqlGet<{ username: string }>('select username from users where username = ?', ['demo_seller']))?.username, 'demo_seller')
    assert.equal(await db.sqlGet('select id from listings where id = ?', ['lst_faraday']), undefined)
    assert.equal(
      (await db.sqlGet<{ title: string }>('select title from listings where id = ?', ['lst_realkookaburra1']))?.title,
      'Silver Australian Kookaburra 2017 MS69 PL'
    )
    assert.equal((await db.sqlGet<{ id: string }>('select id from listings where id = ?', ['lst_qaphotokeep001']))?.id, 'lst_qaphotokeep001')
    assert.equal(await db.sqlGet('select id from orders where id = ?', ['ord_seed_review']), undefined)
    assert.equal(await db.sqlGet('select id from reviews where id = ?', ['rev_seed']), undefined)
    assert.equal(await db.sqlGet('select id from mediators where id = ?', ['med_demo']), undefined)
    const defaults = await db.sqlAll<{ slug: string }>('select slug from bazaar_categories where is_default = 1 order by slug')
    assert.deepEqual(
      defaults.map(row => row.slug),
      ['auctions', 'digital', 'jobs', 'local', 'products', 'services']
    )
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})
