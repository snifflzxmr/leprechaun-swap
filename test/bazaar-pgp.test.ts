import assert from 'node:assert/strict'
import test from 'node:test'
import { unlinkSync } from 'node:fs'
import * as openpgp from 'openpgp'
import { insertTestUser } from './bazaar-fixtures.ts'

const dbPath = `/tmp/bazaar-pgp-${process.pid}.sqlite`

function resetDbFiles() {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      unlinkSync(`${dbPath}${suffix}`)
    } catch {
      // Fresh file for this process.
    }
  }
}

function browserRequest(path: string, init: RequestInit & { token?: string } = {}) {
  const headers = new Headers(init.headers)
  headers.set('origin', 'http://127.0.0.1')
  headers.set('host', '127.0.0.1')
  headers.set('sec-fetch-site', 'same-origin')
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
  if (init.token) headers.set('cookie', `lb_bazaar=${init.token}`)
  return new Request(`http://127.0.0.1/api/bazaar/${path}`, { ...init, headers })
}

function cookieToken(response: Response): string {
  const cookie = response.headers.get('set-cookie') ?? ''
  const match = cookie.match(/lb_bazaar=([^;]+)/)
  assert.ok(match?.[1], 'session cookie missing')
  return match[1]
}

async function jsonOf(response: Response) {
  return (await response.json()) as Record<string, unknown>
}

async function makeKey(name: string) {
  const { privateKey, publicKey } = await openpgp.generateKey({
    type: 'ecc',
    curve: 'curve25519',
    userIDs: [{ name, email: `${name}@example.test` }],
    format: 'armored'
  })
  return {
    publicKey,
    privateKey,
    privateKeyObj: await openpgp.readPrivateKey({ armoredKey: privateKey })
  }
}

async function decryptCode(privateKey: openpgp.PrivateKey, armored: string): Promise<string> {
  const decrypted = await openpgp.decrypt({
    message: await openpgp.readMessage({ armoredMessage: armored }),
    decryptionKeys: privateKey
  })
  const text = String(decrypted.data)
  const match = text.match(/Code:\s*(\S+)/)
  assert.ok(match?.[1], 'challenge code missing')
  return match[1]
}

async function clearsign(privateKey: openpgp.PrivateKey, text: string): Promise<string> {
  return String(
    await openpgp.sign({
      message: await openpgp.createCleartextMessage({ text }),
      signingKeys: privateKey,
      format: 'armored'
    })
  )
}

test('pgp public keys parse, reject secrets, and validate ciphertext', { concurrency: false }, async () => {
  const pgp = await import('../src/lib/bazaar/pgp.ts')
  const keys = await makeKey('parser')
  const parsed = await pgp.parsePublicKey(keys.publicKey)
  assert.equal(parsed.fingerprint.length, 40)
  assert.equal(parsed.fingerprint, parsed.fingerprint.toUpperCase())
  assert.match(parsed.userId ?? '', /parser/)
  await assert.rejects(() => pgp.parsePublicKey(keys.privateKey), /private key/)
  await assert.rejects(() => pgp.parsePublicKey('not a key'), /PGP public key/)
  await assert.rejects(
    () => pgp.parsePublicKey('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'),
    /Seed phrases|PGP public key/
  )

  const expired = await openpgp.generateKey({
    type: 'ecc',
    curve: 'curve25519',
    userIDs: [{ name: 'expired' }],
    date: new Date(Date.now() - 3 * 86_400_000),
    keyExpirationTime: 86_400,
    format: 'armored'
  })
  await assert.rejects(() => pgp.parsePublicKey(expired.publicKey), /expired/)

  const cipher = await pgp.encryptToKeys([parsed.armored], 'hello bazaar')
  assert.equal((await pgp.validateCiphertext(cipher)).includes('BEGIN PGP MESSAGE'), true)
  await assert.rejects(() => pgp.validateCiphertext('plain hello'), /armored PGP ciphertext/)
  await assert.rejects(() => pgp.validateCiphertext(keys.privateKey), /private key/)
})

test('pgp register, login, link, and encrypted messages stay isolated', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  delete process.env.DATABASE_URL
  delete process.env.POSTGRES_URL
  process.env.BAZAAR_DB_PATH = dbPath
  resetDbFiles()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const route = await import('../src/app/api/bazaar/[...path]/route.ts')
    await db.bazaarStore()

    const aliceKeys = await makeKey('alice')
    const bobKeys = await makeKey('bob')
    const carolKeys = await makeKey('carol')

    const passwordSignup = await route.POST(
      browserRequest('auth/signup', { method: 'POST', body: JSON.stringify({ username: 'dana_pw', password: 'password12' }) }),
      { params: Promise.resolve({ path: ['auth', 'signup'] }) }
    )
    assert.equal(passwordSignup.status, 200)

    const privateRegister = await route.POST(
      browserRequest('auth/pgp/start', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'register', username: 'alice_pgp', pgpPublicKey: aliceKeys.privateKey })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'start'] }) }
    )
    assert.equal(privateRegister.status, 400)

    const startAlice = await route.POST(
      browserRequest('auth/pgp/start', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'register', username: 'alice_pgp', pgpPublicKey: aliceKeys.publicKey })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'start'] }) }
    )
    assert.equal(startAlice.status, 200)
    const aliceChallenge = await jsonOf(startAlice)
    const aliceCode = await decryptCode(aliceKeys.privateKeyObj, String(aliceChallenge.encryptedChallenge))
    const finishAlice = await route.POST(
      browserRequest('auth/pgp/finish', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'register', challengeId: aliceChallenge.challengeId, proof: aliceCode })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'finish'] }) }
    )
    assert.equal(finishAlice.status, 200)
    const aliceToken = cookieToken(finishAlice)
    const aliceRow = await db.sqlGet<{ pgp_fingerprint: string; password_hash: string }>(
      'select pgp_fingerprint, password_hash from users where username = ?',
      ['alice_pgp']
    )
    assert.equal(aliceRow?.pgp_fingerprint?.length, 40)
    assert.equal(aliceRow?.password_hash.startsWith('disabled$'), true)

    const replay = await route.POST(
      browserRequest('auth/pgp/finish', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'register', challengeId: aliceChallenge.challengeId, proof: aliceCode })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'finish'] }) }
    )
    assert.equal(replay.status, 400)

    const dup = await route.POST(
      browserRequest('auth/pgp/start', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'register', username: 'alice_dup', pgpPublicKey: aliceKeys.publicKey })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'start'] }) }
    )
    assert.equal(dup.status, 409)

    const startBob = await route.POST(
      browserRequest('auth/pgp/start', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'register', username: 'bob_pgp', pgpPublicKey: bobKeys.publicKey })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'start'] }) }
    )
    const bobChallenge = await jsonOf(startBob)
    const bobSigned = await clearsign(bobKeys.privateKeyObj, String(bobChallenge.cleartextChallenge))
    const finishBob = await route.POST(
      browserRequest('auth/pgp/finish', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'register', challengeId: bobChallenge.challengeId, proof: bobSigned })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'finish'] }) }
    )
    assert.equal(finishBob.status, 200)
    const bobToken = cookieToken(finishBob)

    const passwordLoginPgpOnly = await route.POST(
      browserRequest('auth/login', { method: 'POST', body: JSON.stringify({ username: 'alice_pgp', password: 'password12' }) }),
      { params: Promise.resolve({ path: ['auth', 'login'] }) }
    )
    assert.equal(passwordLoginPgpOnly.status, 401)
    assert.equal((await jsonOf(passwordLoginPgpOnly)).error, 'Invalid username or password')

    const loginStart = await route.POST(
      browserRequest('auth/pgp/start', { method: 'POST', body: JSON.stringify({ purpose: 'login', username: 'alice_pgp' }) }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'start'] }) }
    )
    assert.equal(loginStart.status, 200)
    const loginChallenge = await jsonOf(loginStart)
    const loginCode = await decryptCode(aliceKeys.privateKeyObj, String(loginChallenge.encryptedChallenge))
    const loginFinish = await route.POST(
      browserRequest('auth/pgp/finish', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'login', challengeId: loginChallenge.challengeId, proof: loginCode })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'finish'] }) }
    )
    assert.equal(loginFinish.status, 200)
    assert.match(loginFinish.headers.get('set-cookie') ?? '', /HttpOnly/)
    assert.match(loginFinish.headers.get('set-cookie') ?? '', /SameSite=Lax/)

    const loginReplay = await route.POST(
      browserRequest('auth/pgp/finish', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'login', challengeId: loginChallenge.challengeId, proof: loginCode })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'finish'] }) }
    )
    assert.equal(loginReplay.status, 400)

    const expireStart = await route.POST(
      browserRequest('auth/pgp/start', { method: 'POST', body: JSON.stringify({ purpose: 'login', username: aliceRow?.pgp_fingerprint }) }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'start'] }) }
    )
    const expireChallenge = await jsonOf(expireStart)
    await db.sqlRun('update pgp_challenges set expires_at = ? where id = ?', ['2000-01-01T00:00:00.000Z', expireChallenge.challengeId])
    const expireCode = await decryptCode(aliceKeys.privateKeyObj, String(expireChallenge.encryptedChallenge))
    const expireFinish = await route.POST(
      browserRequest('auth/pgp/finish', {
        method: 'POST',
        body: JSON.stringify({ purpose: 'login', challengeId: expireChallenge.challengeId, proof: expireCode })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'finish'] }) }
    )
    assert.equal(expireFinish.status, 400)
    assert.match(String((await jsonOf(expireFinish)).error), /expired/)

    const dana = await db.sqlGet<{ id: string }>('select id from users where username = ?', ['dana_pw'])
    assert.ok(dana)
    const auth = await import('../src/lib/bazaar/auth.ts')
    const danaToken = await auth.createSession(dana.id)
    const linkStart = await route.POST(
      browserRequest('auth/pgp/start', {
        method: 'POST',
        token: danaToken,
        body: JSON.stringify({ purpose: 'link', pgpPublicKey: carolKeys.publicKey })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'start'] }) }
    )
    assert.equal(linkStart.status, 200)
    const linkChallenge = await jsonOf(linkStart)
    const linkSigned = await clearsign(carolKeys.privateKeyObj, String(linkChallenge.cleartextChallenge))
    const linkFinish = await route.POST(
      browserRequest('auth/pgp/finish', {
        method: 'POST',
        token: danaToken,
        body: JSON.stringify({ purpose: 'link', challengeId: linkChallenge.challengeId, proof: linkSigned })
      }),
      { params: Promise.resolve({ path: ['auth', 'pgp', 'finish'] }) }
    )
    assert.equal(linkFinish.status, 200)
    const danaLinked = await db.sqlGet<{ pgp_fingerprint: string }>('select pgp_fingerprint from users where username = ?', ['dana_pw'])
    assert.equal(danaLinked?.pgp_fingerprint, String(linkChallenge.fingerprint))

    const unsignedDm = await route.GET(new Request('http://127.0.0.1/api/bazaar/dm'), { params: Promise.resolve({ path: ['dm'] }) })
    assert.equal(unsignedDm.status, 401)

    const csrf = await route.POST(
      new Request('http://127.0.0.1/api/bazaar/dm', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: `lb_bazaar=${aliceToken}` },
        body: JSON.stringify({ to: 'bob_pgp', ciphertext: 'nope' })
      }),
      { params: Promise.resolve({ path: ['dm'] }) }
    )
    assert.equal(csrf.status, 403)

    const pgpLib = await import('../src/lib/bazaar/pgp.ts')
    const cipher = await pgpLib.encryptToKeys([bobKeys.publicKey, aliceKeys.publicKey], 'secret trade note')
    const sent = await route.POST(
      browserRequest('dm', { method: 'POST', token: aliceToken, body: JSON.stringify({ to: 'bob_pgp', ciphertext: cipher }) }),
      { params: Promise.resolve({ path: ['dm'] }) }
    )
    assert.equal(sent.status, 200)

    const plaintext = await route.POST(
      browserRequest('dm', { method: 'POST', token: aliceToken, body: JSON.stringify({ to: 'bob_pgp', ciphertext: 'hello in the clear' }) }),
      { params: Promise.resolve({ path: ['dm'] }) }
    )
    assert.equal(plaintext.status, 400)

    const privateDm = await route.POST(
      browserRequest('dm', { method: 'POST', token: aliceToken, body: JSON.stringify({ to: 'bob_pgp', ciphertext: bobKeys.privateKey }) }),
      { params: Promise.resolve({ path: ['dm'] }) }
    )
    assert.equal(privateDm.status, 400)

    await insertTestUser(db, { id: 'usr_nopgp', username: 'nopgp_user' })
    const noPgp = await route.POST(
      browserRequest('dm', { method: 'POST', token: aliceToken, body: JSON.stringify({ to: 'nopgp_user', ciphertext: cipher }) }),
      { params: Promise.resolve({ path: ['dm'] }) }
    )
    assert.equal(noPgp.status, 400)
    assert.match(String((await jsonOf(noPgp)).error), /register a PGP key/)

    const bobThread = await route.GET(browserRequest('dm/alice_pgp', { token: bobToken }), {
      params: Promise.resolve({ path: ['dm', 'alice_pgp'] })
    })
    assert.equal(bobThread.status, 200)
    const bobView = (await bobThread.json()) as { messages: Array<{ ciphertext: string; sender: string }> }
    assert.equal(bobView.messages.length, 1)
    assert.equal(bobView.messages[0]?.ciphertext.includes('BEGIN PGP MESSAGE'), true)
    const opened = await openpgp.decrypt({
      message: await openpgp.readMessage({ armoredMessage: bobView.messages[0]!.ciphertext }),
      decryptionKeys: bobKeys.privateKeyObj
    })
    assert.equal(String(opened.data), 'secret trade note')
    const senderCopy = await openpgp.decrypt({
      message: await openpgp.readMessage({ armoredMessage: cipher }),
      decryptionKeys: aliceKeys.privateKeyObj
    })
    assert.equal(String(senderCopy.data), 'secret trade note')

    const stranger = await insertTestUser(db, { id: 'usr_stranger', username: 'stranger_pgp' })
    const strangerToken = await auth.createSession(stranger.id)
    const leaked = await route.GET(browserRequest('dm/alice_pgp', { token: strangerToken }), {
      params: Promise.resolve({ path: ['dm', 'alice_pgp'] })
    })
    assert.equal(leaked.status, 200)
    const leakedView = (await leaked.json()) as { messages: unknown[] }
    assert.equal(leakedView.messages.length, 0)
    const strangerThreads = await route.GET(browserRequest('dm', { token: strangerToken }), { params: Promise.resolve({ path: ['dm'] }) })
    const strangerList = (await strangerThreads.json()) as { threads: unknown[] }
    assert.equal(strangerList.threads.length, 0)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})
