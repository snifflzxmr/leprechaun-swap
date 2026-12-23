import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, unlinkSync } from 'node:fs'
import { insertTestUser } from './bazaar-fixtures.ts'

const dbPath = `/tmp/bazaar-chat-${process.pid}.sqlite`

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

test('bazaar chat stays signed-in only and rejects unsafe posts', { concurrency: false }, async () => {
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

    const chatUi = readFileSync(new URL('../src/components/bazaar/chat.tsx', import.meta.url), 'utf8')
    const accountUi = readFileSync(new URL('../src/components/bazaar/account.tsx', import.meta.url), 'utf8')
    const shellUi = readFileSync(new URL('../src/components/bazaar/shell.tsx', import.meta.url), 'utf8')
    assert.equal(chatUi.includes('dangerouslySetInnerHTML'), false)
    assert.match(chatUi, /signed-in members only/)
    assert.match(chatUi, /\/bazaar\/login/)
    assert.match(chatUi, /\/bazaar\/seller\/\$\{encodeURIComponent\(message\.username\)\}/)
    assert.match(chatUi, /View Profile/)
    assert.match(accountUi, /View Profile/)
    assert.match(accountUi, /\/bazaar\/seller\/\$\{encodeURIComponent\(me\.user\.username\)\}/)
    assert.match(shellUi, />\s*Profile\s*</)
    assert.match(shellUi, /\/bazaar\/seller\/\$\{encodeURIComponent\(me\.user\.username\)\}/)
    assert.match(shellUi, /href="\/bazaar\/chat"/)
    const schema = readFileSync(new URL('../src/lib/bazaar/db.ts', import.meta.url), 'utf8')
    assert.match(schema, /create table if not exists bazaar_chat_messages/)
    assert.match(schema, /bazaar_chat_messages_created_idx/)
    assert.equal(schema.toLowerCase().includes('drop table'), false)

    const unsignedGet = await route.GET(new Request('http://127.0.0.1/api/bazaar/chat'), {
      params: Promise.resolve({ path: ['chat'] })
    })
    assert.equal(unsignedGet.status, 401)
    const unsignedGetBody = await jsonOf(unsignedGet)
    assert.equal(unsignedGetBody.error, 'sign in required')
    assert.equal('messages' in unsignedGetBody, false)

    const unsignedPost = await route.POST(
      browserRequest('chat', { method: 'POST', body: JSON.stringify({ body: 'hello from a stranger' }) }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(unsignedPost.status, 401)
    const unsignedPostBody = await jsonOf(unsignedPost)
    assert.equal(unsignedPostBody.error, 'sign in required')
    assert.equal('message' in unsignedPostBody, false)

    const alice = await insertTestUser(db, { id: 'usr_chat_alice', username: 'chat_alice' })
    const bob = await insertTestUser(db, { id: 'usr_chat_bob', username: 'chat_bob' })
    const mediator = await insertTestUser(db, { id: 'usr_chat_mediator', username: 'chat_mediator' })
    await db.sqlRun('update users set pgp_fingerprint = ? where id = ?', ['A1B2C3D4E5F60718293A4B5C6D7E8F9012345678', alice.id])
    await db.sqlRun(
      'insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages, active) values (?, ?, ?, ?, ?, ?, ?, 1)',
      ['med_chatdesk', mediator.id, 'Chat Desk', 'Community mediator for chat badge checks.', '1%', 'Remote', 'English']
    )
    const aliceToken = await auth.createSession(alice.id)
    const bobToken = await auth.createSession(bob.id)
    const mediatorToken = await auth.createSession(mediator.id)

    const csrf = await route.POST(
      new Request('http://127.0.0.1/api/bazaar/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: `lb_bazaar=${aliceToken}` },
        body: JSON.stringify({ body: 'csrf attempt' })
      }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(csrf.status, 403)

    const empty = await route.POST(
      browserRequest('chat', { method: 'POST', token: aliceToken, body: JSON.stringify({ body: '   ' }) }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(empty.status, 400)

    const tooLong = await route.POST(
      browserRequest('chat', { method: 'POST', token: aliceToken, body: JSON.stringify({ body: 'a'.repeat(1001) }) }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(tooLong.status, 400)

    const seed = await route.POST(
      browserRequest('chat', {
        method: 'POST',
        token: aliceToken,
        body: JSON.stringify({ body: 'abandon ability able about above absent absorb abstract absurd abuse access accident' })
      }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(seed.status, 400)
    assert.match(String((await jsonOf(seed)).error), /seed phrase or private key/)

    const privateKey = await route.POST(
      browserRequest('chat', {
        method: 'POST',
        token: aliceToken,
        body: JSON.stringify({ body: '-----BEGIN PGP PRIVATE KEY BLOCK-----\nnot a real key\n-----END PGP PRIVATE KEY BLOCK-----' })
      }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(privateKey.status, 400)

    const first = await route.POST(
      browserRequest('chat', { method: 'POST', token: aliceToken, body: JSON.stringify({ body: 'first community note' }) }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(first.status, 200)
    const firstMessage = (await jsonOf(first)).message as {
      id: string
      username: string
      body: string
      pgpVerified: boolean
      isMediator: boolean
      mine: boolean
    }
    assert.equal(firstMessage.username, 'chat_alice')
    assert.equal(firstMessage.body, 'first community note')
    assert.equal(firstMessage.pgpVerified, true)
    assert.equal(firstMessage.isMediator, false)
    assert.equal(firstMessage.mine, true)

    const second = await route.POST(
      browserRequest('chat', { method: 'POST', token: mediatorToken, body: JSON.stringify({ body: 'mediator checking in' }) }),
      { params: Promise.resolve({ path: ['chat'] }) }
    )
    assert.equal(second.status, 200)
    const secondMessage = (await jsonOf(second)).message as { id: string; isMediator: boolean; username: string }
    assert.equal(secondMessage.username, 'chat_mediator')
    assert.equal(secondMessage.isMediator, true)

    const listed = await route.GET(browserRequest('chat', { token: bobToken }), { params: Promise.resolve({ path: ['chat'] }) })
    assert.equal(listed.status, 200)
    const listedBody = (await listed.json()) as {
      messages: Array<{ id: string; username: string; body: string; pgpVerified: boolean; isMediator: boolean; mine: boolean }>
    }
    assert.equal(listedBody.messages.length, 2)
    assert.equal(listedBody.messages[0]?.body, 'first community note')
    assert.equal(listedBody.messages[1]?.body, 'mediator checking in')
    assert.equal(listedBody.messages[0]?.pgpVerified, true)
    assert.equal(listedBody.messages[1]?.isMediator, true)
    assert.equal(listedBody.messages[0]?.mine, false)

    const after = await route.GET(browserRequest(`chat?after=${firstMessage.id}`, { token: bobToken }), {
      params: Promise.resolve({ path: ['chat'] })
    })
    const afterBody = (await after.json()) as { messages: Array<{ id: string }> }
    assert.equal(afterBody.messages.length, 1)
    assert.equal(afterBody.messages[0]?.id, secondMessage.id)

    const limited = await route.GET(browserRequest('chat?limit=1', { token: bobToken }), { params: Promise.resolve({ path: ['chat'] }) })
    const limitedBody = (await limited.json()) as { messages: Array<{ body: string }> }
    assert.equal(limitedBody.messages.length, 1)
    assert.equal(limitedBody.messages[0]?.body, 'mediator checking in')

    const stolen = await route.POST(
      browserRequest('chat/delete', { method: 'POST', token: bobToken, body: JSON.stringify({ id: firstMessage.id }) }),
      { params: Promise.resolve({ path: ['chat', 'delete'] }) }
    )
    assert.equal(stolen.status, 403)
    const stillThere = await db.sqlGet<{ id: string }>('select id from bazaar_chat_messages where id = ?', [firstMessage.id])
    assert.equal(stillThere?.id, firstMessage.id)

    const stolenDelete = await route.DELETE(browserRequest(`chat/${firstMessage.id}`, { method: 'DELETE', token: bobToken }), {
      params: Promise.resolve({ path: ['chat', firstMessage.id] })
    })
    assert.equal(stolenDelete.status, 403)

    const ownDelete = await route.POST(
      browserRequest('chat/delete', { method: 'POST', token: aliceToken, body: JSON.stringify({ id: firstMessage.id }) }),
      { params: Promise.resolve({ path: ['chat', 'delete'] }) }
    )
    assert.equal(ownDelete.status, 200)
    const gone = await db.sqlGet<{ id: string }>('select id from bazaar_chat_messages where id = ?', [firstMessage.id])
    assert.equal(gone, undefined)

    const remaining = await route.GET(browserRequest('chat', { token: aliceToken }), { params: Promise.resolve({ path: ['chat'] }) })
    const remainingBody = (await remaining.json()) as { messages: Array<{ id: string }> }
    assert.equal(remainingBody.messages.length, 1)
    assert.equal(remainingBody.messages[0]?.id, secondMessage.id)

    const stored = await db.sqlGet<{ n: number }>('select count(*) as n from bazaar_chat_messages')
    assert.equal(Number(stored?.n), 1)
    const users = await db.sqlGet<{ n: number }>('select count(*) as n from users')
    assert.equal(Number(users?.n) >= 3, true)
  } finally {
    if (previousDatabase === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previousDatabase
    if (previousPostgres === undefined) delete process.env.POSTGRES_URL
    else process.env.POSTGRES_URL = previousPostgres
    if (previousPath === undefined) delete process.env.BAZAAR_DB_PATH
    else process.env.BAZAAR_DB_PATH = previousPath
  }
})
