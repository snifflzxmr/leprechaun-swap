import assert from 'node:assert/strict'
import test from 'node:test'
import { unlinkSync } from 'node:fs'
import { insertTestUser } from './bazaar-fixtures.ts'

const dbPath = `/tmp/bazaar-avatar-${process.pid}.sqlite`

const PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const JPEG_1X1 =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAALCAABAAEDAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='
const WEBP_1X1 = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=='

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

async function jsonOf(response: Response) {
  return (await response.json()) as Record<string, unknown>
}

test('avatar parser accepts png jpeg webp and rejects svg invalid and oversized payloads', async () => {
  const image = await import('../src/lib/bazaar/image.ts')
  assert.equal(image.parseAvatarImage(PNG_1X1)?.startsWith('data:image/png;base64,'), true)
  assert.equal(image.parseAvatarImage(JPEG_1X1)?.startsWith('data:image/jpeg;base64,'), true)
  assert.equal(image.parseAvatarImage(WEBP_1X1)?.startsWith('data:image/webp;base64,'), true)
  assert.equal(image.parseAvatarImage(null), null)
  assert.equal(image.parseAvatarImage(''), null)
  assert.throws(() => image.parseAvatarImage('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+'), /PNG, JPEG, or WebP/)
  assert.throws(() => image.parseAvatarImage('https://evil.example/avatar.png'), /PNG, JPEG, or WebP/)
  assert.throws(() => image.parseAvatarImage('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), /PNG, JPEG, or WebP/)
  assert.throws(() => image.parseAvatarImage('data:image/png;base64,@@@@'), /PNG, JPEG, or WebP/)
  const huge = Buffer.alloc(500_001, 0)
  huge[0] = 0x89
  huge[1] = 0x50
  huge[2] = 0x4e
  huge[3] = 0x47
  huge[4] = 0x0d
  huge[5] = 0x0a
  huge[6] = 0x1a
  huge[7] = 0x0a
  assert.throws(() => image.parseAvatarImage(`data:image/png;base64,${huge.toString('base64')}`), /too large/)
})

test('avatar upload stays signed-in, csrf-checked, removable, and visible on profile and chat', { concurrency: false }, async () => {
  const previousDatabase = process.env.DATABASE_URL
  const previousPostgres = process.env.POSTGRES_URL
  const previousPath = process.env.BAZAAR_DB_PATH
  delete process.env.DATABASE_URL
  delete process.env.POSTGRES_URL
  process.env.BAZAAR_DB_PATH = dbPath
  resetDbFiles()
  try {
    const db = await import('../src/lib/bazaar/db.ts')
    const auth = await import('../src/lib/bazaar/auth.ts')
    const route = await import('../src/app/api/bazaar/[...path]/route.ts')
    await db.bazaarStore()

    const unsigned = await route.POST(
      browserRequest('account/avatar', { method: 'POST', body: JSON.stringify({ avatarUrl: PNG_1X1 }) }),
      { params: Promise.resolve({ path: ['account', 'avatar'] }) }
    )
    assert.equal(unsigned.status, 401)

    const alice = await insertTestUser(db, { id: 'usr_avatar_alice', username: 'avatar_alice' })
    const token = await auth.createSession(alice.id)

    const csrf = await route.POST(
      new Request('http://127.0.0.1/api/bazaar/account/avatar', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: `lb_bazaar=${token}` },
        body: JSON.stringify({ avatarUrl: PNG_1X1 })
      }),
      { params: Promise.resolve({ path: ['account', 'avatar'] }) }
    )
    assert.equal(csrf.status, 403)

    const svg = await route.POST(
      browserRequest('account/avatar', {
        method: 'POST',
        token,
        body: JSON.stringify({ avatarUrl: 'data:image/svg+xml;base64,PHN2Zy8+' })
      }),
      { params: Promise.resolve({ path: ['account', 'avatar'] }) }
    )
    assert.equal(svg.status, 400)

    const saved = await route.POST(
      browserRequest('account/avatar', { method: 'POST', token, body: JSON.stringify({ avatarUrl: PNG_1X1 }) }),
      { params: Promise.resolve({ path: ['account', 'avatar'] }) }
    )
    assert.equal(saved.status, 200)
    const savedBody = await jsonOf(saved)
    assert.equal(String(savedBody.avatarUrl).startsWith('data:image/png;base64,'), true)

    const me = await route.GET(browserRequest('me', { token }), { params: Promise.resolve({ path: ['me'] }) })
    const meBody = (await me.json()) as { user: { avatarUrl: string | null } }
    assert.equal(meBody.user.avatarUrl?.startsWith('data:image/png;base64,'), true)

    const profile = await route.GET(browserRequest('sellers/avatar_alice'), {
      params: Promise.resolve({ path: ['sellers', 'avatar_alice'] })
    })
    const profileBody = (await profile.json()) as { profile: { avatarUrl: string | null } }
    assert.equal(profileBody.profile.avatarUrl?.startsWith('data:image/png;base64,'), true)

    const posted = await route.POST(
      browserRequest('chat', { method: 'POST', token, body: JSON.stringify({ body: 'avatar check' }) }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(posted.status, 200)
    const chat = await route.GET(browserRequest('chat', { token }), { params: Promise.resolve({ path: ['chat'] }) })
    const chatBody = (await chat.json()) as { messages: Array<{ avatarUrl: string | null; username: string }> }
    assert.equal(chatBody.messages.at(-1)?.username, 'avatar_alice')
    assert.equal(chatBody.messages.at(-1)?.avatarUrl?.startsWith('data:image/png;base64,'), true)

    const removed = await route.POST(
      browserRequest('account/avatar', { method: 'POST', token, body: JSON.stringify({ avatarUrl: null }) }),
      { params: Promise.resolve({ path: ['account', 'avatar'] }) }
    )
    assert.equal(removed.status, 200)
    assert.equal((await jsonOf(removed)).avatarUrl, null)
    const cleared = await db.sqlGet<{ avatar_url: string | null }>('select avatar_url from users where id = ?', [alice.id])
    assert.equal(cleared?.avatar_url, null)
    const after = await route.GET(browserRequest('sellers/avatar_alice'), {
      params: Promise.resolve({ path: ['sellers', 'avatar_alice'] })
    })
    const afterBody = (await after.json()) as { profile: { avatarUrl: string | null } }
    assert.equal(afterBody.profile.avatarUrl, null)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})
