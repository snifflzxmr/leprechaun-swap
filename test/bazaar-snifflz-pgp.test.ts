import assert from 'node:assert/strict'
import test from 'node:test'
import { unlinkSync } from 'node:fs'
import { insertTestUser, TEST_XMR_ADDRESS } from './bazaar-fixtures.ts'

const dbPath = `/tmp/bazaar-snifflz-pgp-${process.pid}.sqlite`
let prepared = false

function resetDbFiles() {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      unlinkSync(`${dbPath}${suffix}`)
    } catch {
      // Fresh file for this process.
    }
  }
}

function prepareEnv() {
  delete process.env.DATABASE_URL
  delete process.env.POSTGRES_URL
  process.env.BAZAAR_DB_PATH = dbPath
  if (!prepared) {
    resetDbFiles()
    prepared = true
  }
}

function browserRequest(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set('origin', 'http://127.0.0.1')
  headers.set('host', '127.0.0.1')
  headers.set('sec-fetch-site', 'same-origin')
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
  return new Request(`http://127.0.0.1/api/bazaar/${path}`, { ...init, headers })
}

const OTHER_FINGERPRINT = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
const OTHER_PUBLIC_KEY = `-----BEGIN PGP PUBLIC KEY BLOCK-----

mDMEZotherKeyMaterialUsedOnlyAsAPlaceholderForAnAlreadyLinkedAccount
-----END PGP PUBLIC KEY BLOCK-----`

test('snifflz PGP key is linked once when the account has none', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const cleanup = await import('../src/lib/bazaar/cleanup.ts')
    const pgp = await import('../src/lib/bazaar/pgp.ts')
    const store = await db.bazaarStore()

    await cleanup.ensureSnifflzPgpKey(store)
    assert.equal(await db.sqlGet('select id from users where username = ?', ['snifflz']), undefined)

    await insertTestUser(db, { id: 'usr_snifflzpgp00001', username: 'snifflz' })
    await insertTestUser(db, { id: 'usr_otherpgp000001', username: 'other_seller' })
    await db.sqlRun(
      `insert into listings (id, seller_id, title, summary, description, category, delivery_type, price_xmr, payment_direct, payment_escrow, xmr_address, status, created_at)
       values (?, ?, ?, ?, ?, 'products', 'physical', '0.42', 1, 0, ?, 'active', ?)`,
      [
        'lst_snifflzkeep001',
        'usr_snifflzpgp00001',
        'Keep this listing',
        'PGP linking must leave listings alone.',
        'A real listing used to prove the PGP hook never edits inventory.',
        TEST_XMR_ADDRESS,
        '2026-12-20T12:00:00.000Z'
      ]
    )
    await db.sqlRun(
      'insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages, active) values (?, ?, ?, ?, ?, ?, ?, 1)',
      ['med_snifflz', 'usr_snifflzpgp00001', 'snifflz', 'Existing mediator profile.', '1% dispute fee', 'US', 'English']
    )

    await cleanup.ensureSnifflzPgpKey(store)
    const linked = await db.sqlGet<{ pgp_public_key: string; pgp_fingerprint: string }>(
      'select pgp_public_key, pgp_fingerprint from users where username = ?',
      ['snifflz']
    )
    assert.equal(linked?.pgp_fingerprint, cleanup.SNIFFLZ_PGP_FINGERPRINT)
    assert.equal(linked?.pgp_public_key, cleanup.SNIFFLZ_PGP_PUBLIC_KEY)

    const parsed = await pgp.parsePublicKey(linked?.pgp_public_key ?? '')
    assert.equal(parsed.fingerprint, cleanup.SNIFFLZ_PGP_FINGERPRINT)
    const issued = await pgp.issuePgpChallenge({
      purpose: 'login',
      publicKey: linked?.pgp_public_key ?? '',
      username: 'snifflz',
      userId: 'usr_snifflzpgp00001'
    })
    assert.equal(issued.fingerprint, cleanup.SNIFFLZ_PGP_FINGERPRINT)
    assert.equal(issued.encryptedChallenge.includes('BEGIN PGP MESSAGE'), true)

    const route = await import('../src/app/api/bazaar/[...path]/route.ts')
    const loginStart = await route.POST(
      browserRequest('auth/pgp/start', { method: 'POST', body: JSON.stringify({ purpose: 'login', username: 'snifflz' }) }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'start'] }) }
    )
    assert.equal(loginStart.status, 200)
    const challenge = (await loginStart.json()) as { fingerprint: string; encryptedChallenge: string }
    assert.equal(challenge.fingerprint, cleanup.SNIFFLZ_PGP_FINGERPRINT)
    assert.equal(challenge.encryptedChallenge.includes('BEGIN PGP MESSAGE'), true)

    const other = await db.sqlGet<{ pgp_fingerprint: string | null }>('select pgp_fingerprint from users where username = ?', ['other_seller'])
    assert.equal(other?.pgp_fingerprint, null)
    assert.equal((await db.sqlGet<{ title: string }>('select title from listings where id = ?', ['lst_snifflzkeep001']))?.title, 'Keep this listing')
    assert.equal(
      (await db.sqlGet<{ blurb: string }>('select blurb from mediators where id = ?', ['med_snifflz']))?.blurb,
      'Existing mediator profile.'
    )

    await cleanup.ensureSnifflzPgpKey(store)
    const again = await db.sqlGet<{ pgp_public_key: string; pgp_fingerprint: string }>(
      'select pgp_public_key, pgp_fingerprint from users where username = ?',
      ['snifflz']
    )
    assert.equal(again?.pgp_fingerprint, cleanup.SNIFFLZ_PGP_FINGERPRINT)
    assert.equal(again?.pgp_public_key, cleanup.SNIFFLZ_PGP_PUBLIC_KEY)
    const holders = await db.sqlGet<{ n: number }>('select count(*) as n from users where pgp_fingerprint = ?', [cleanup.SNIFFLZ_PGP_FINGERPRINT])
    assert.equal(Number(holders?.n), 1)

    const dbSource = await import('node:fs').then(fs => fs.readFileSync(new URL('../src/lib/bazaar/db.ts', import.meta.url), 'utf8'))
    assert.match(dbSource, /ensureSnifflzPgpKey/)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})

test('snifflz keeps an already-linked different PGP key', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  prepareEnv()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const cleanup = await import('../src/lib/bazaar/cleanup.ts')
    const store = await db.bazaarStore()

    const existing = await db.sqlGet<{ id: string }>('select id from users where username = ?', ['snifflz'])
    if (!existing) await insertTestUser(db, { id: 'usr_snifflzpgp00002', username: 'snifflz' })
    await db.sqlRun('update users set pgp_public_key = ?, pgp_fingerprint = ? where username = ?', [
      OTHER_PUBLIC_KEY,
      OTHER_FINGERPRINT,
      'snifflz'
    ])
    await cleanup.ensureSnifflzPgpKey(store)
    await cleanup.ensureSnifflzPgpKey(store)

    const kept = await db.sqlGet<{ pgp_public_key: string; pgp_fingerprint: string }>(
      'select pgp_public_key, pgp_fingerprint from users where username = ?',
      ['snifflz']
    )
    assert.equal(kept?.pgp_fingerprint, OTHER_FINGERPRINT)
    assert.equal(kept?.pgp_public_key, OTHER_PUBLIC_KEY)
    const holders = await db.sqlGet<{ n: number }>('select count(*) as n from users where pgp_fingerprint = ?', [cleanup.SNIFFLZ_PGP_FINGERPRINT])
    assert.equal(Number(holders?.n), 0)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})
