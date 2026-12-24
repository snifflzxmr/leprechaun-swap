import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { PRIMARY_HOST } from '../src/config.ts'
import { apexCanonicalUrl, isApexHost, NIP05_HEADERS, NIP05_NAMES, NIP05_PATH, NIP05_PUBKEY, nip05Document } from '../src/lib/nostr-nip05.ts'
import { corpForPath, documentSecurityHeaders } from '../src/lib/security-headers.ts'
import { proxy } from '../src/proxy.ts'

function request(url: string, init?: { method?: string; headers?: Record<string, string> }) {
  const parsed = new URL(url)
  return new NextRequest(url, {
    method: init?.method ?? 'GET',
    headers: {
      host: parsed.host,
      ...init?.headers
    }
  })
}

async function jsonBody(res: Response) {
  return JSON.parse(await res.text()) as { names: Record<string, string> }
}

function assertNip05Headers(res: Response) {
  assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8')
  assert.equal(res.headers.get('access-control-allow-origin'), '*')
  assert.equal(res.headers.get('cross-origin-resource-policy'), 'cross-origin')
  assert.equal(res.headers.get('cache-control'), 'public, max-age=300')
}

function assertObservatoryHeaders(res: Response) {
  assert.equal(res.headers.get('strict-transport-security'), 'max-age=63072000')
  assert.equal((res.headers.get('strict-transport-security') ?? '').includes('includeSubDomains'), false)
  assert.equal(res.headers.get('x-frame-options'), 'DENY')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  assert.match(res.headers.get('content-security-policy') ?? '', /nonce-/)
  assert.match(res.headers.get('content-security-policy') ?? '', /default-src 'self'/)
}

test('NIP-05 document lists snifflz and the root identifier, and filters by name', () => {
  assert.equal(NIP05_PUBKEY, 'ff71a1590724f3b691aaca27408fd05369d64e67c4aa6f533ca72537157b0f62')
  assert.deepEqual(nip05Document(null, false), { names: { snifflz: NIP05_PUBKEY, _: NIP05_PUBKEY } })
  assert.deepEqual(nip05Document('snifflz', true), { names: { snifflz: NIP05_PUBKEY } })
  assert.deepEqual(nip05Document('SNIFFLZ', true), { names: { snifflz: NIP05_PUBKEY } })
  assert.deepEqual(nip05Document('_', true), { names: { _: NIP05_PUBKEY } })
  assert.deepEqual(nip05Document('foo', true), { names: {} })
  assert.deepEqual(NIP05_NAMES, { snifflz: NIP05_PUBKEY, _: NIP05_PUBKEY })
})

test('GET /.well-known/nostr.json returns the full NIP-05 map and CORS headers', async () => {
  const res = await proxy(request(`https://${PRIMARY_HOST}${NIP05_PATH}`))
  assert.equal(res.status, 200)
  assert.deepEqual(await jsonBody(res), { names: { snifflz: NIP05_PUBKEY, _: NIP05_PUBKEY } })
  assertNip05Headers(res)
  assertObservatoryHeaders(res)
})

test('?name= filters NIP-05 names case-insensitively and unknown names return an empty map', async () => {
  const snifflz = await proxy(request(`https://${PRIMARY_HOST}${NIP05_PATH}?name=snifflz`))
  assert.equal(snifflz.status, 200)
  assert.deepEqual(await jsonBody(snifflz), { names: { snifflz: NIP05_PUBKEY } })
  assertNip05Headers(snifflz)

  const upper = await proxy(request(`https://${PRIMARY_HOST}${NIP05_PATH}?name=SNIFFLZ`))
  assert.equal(upper.status, 200)
  assert.deepEqual(await jsonBody(upper), { names: { snifflz: NIP05_PUBKEY } })

  const root = await proxy(request(`https://${PRIMARY_HOST}${NIP05_PATH}?name=_`))
  assert.equal(root.status, 200)
  assert.deepEqual(await jsonBody(root), { names: { _: NIP05_PUBKEY } })

  const missing = await proxy(request(`https://${PRIMARY_HOST}${NIP05_PATH}?name=foo`))
  assert.equal(missing.status, 200)
  assert.deepEqual(await jsonBody(missing), { names: {} })
  assertNip05Headers(missing)
})

test('OPTIONS /.well-known/nostr.json is a CORS preflight with the NIP-05 headers', async () => {
  const res = await proxy(request(`https://${PRIMARY_HOST}${NIP05_PATH}`, { method: 'OPTIONS' }))
  assert.equal(res.status, 204)
  assert.equal(await res.text(), '')
  assertNip05Headers(res)
  assert.equal(res.headers.get('access-control-allow-methods'), NIP05_HEADERS['Access-Control-Allow-Methods'])
})

test('NIP-05 CORP override stays on this route and other routes keep same-origin', async () => {
  assert.equal(corpForPath(NIP05_PATH, false), 'cross-origin')
  assert.equal(corpForPath('/', false), 'same-origin')
  assert.equal(corpForPath('/llms.txt', false), 'same-origin')
  const served = Object.fromEntries(documentSecurityHeaders(false, 'test-nonce').map(header => [header.key, header.value]))
  assert.equal(served['Cross-Origin-Resource-Policy'], 'same-origin')
  assert.equal(served['Strict-Transport-Security'], 'max-age=63072000')

  const home = await proxy(request(`https://${PRIMARY_HOST}/`))
  assert.equal(home.headers.get('cross-origin-resource-policy'), 'same-origin')
  assert.match(home.headers.get('content-security-policy') ?? '', /nonce-/)

  const discovery = await proxy(request(`https://${PRIMARY_HOST}/llms.txt`))
  assert.equal(discovery.status, 200)
  assert.equal(discovery.headers.get('cross-origin-resource-policy'), 'same-origin')
  assert.equal(discovery.headers.get('x-frame-options'), 'DENY')
  assert.equal(discovery.headers.get('strict-transport-security'), 'max-age=63072000')
})

test('apex leprechaunswap.io serves NIP-05 without redirecting and canonicalizes every other path', async () => {
  assert.equal(isApexHost('leprechaunswap.io'), true)
  assert.equal(isApexHost('Leprechaunswap.IO:443'), true)
  assert.equal(isApexHost('www.leprechaunswap.io'), false)
  assert.equal(isApexHost('localhost:3000'), false)
  assert.equal(apexCanonicalUrl('/faq', '?x=1'), 'https://www.leprechaunswap.io/faq?x=1')

  const nip05 = await proxy(request(`https://leprechaunswap.io${NIP05_PATH}?name=snifflz`, { headers: { host: 'Leprechaunswap.IO:443' } }))
  assert.equal(nip05.status, 200)
  assert.equal(nip05.headers.get('location'), null)
  assert.deepEqual(await jsonBody(nip05), { names: { snifflz: NIP05_PUBKEY } })
  assertNip05Headers(nip05)

  const home = await proxy(request('https://leprechaunswap.io/?utm=1', { headers: { host: 'leprechaunswap.io' } }))
  assert.equal(home.status, 308)
  assert.equal(home.headers.get('location'), 'https://www.leprechaunswap.io/?utm=1')

  const page = await proxy(request('https://leprechaunswap.io/faq?x=1', { headers: { host: 'LEPRECHAUNSWAP.IO' } }))
  assert.equal(page.status, 308)
  assert.equal(page.headers.get('location'), 'https://www.leprechaunswap.io/faq?x=1')
})

test('www, preview, and localhost hosts are not apex-redirected', async () => {
  const www = await proxy(request(`https://${PRIMARY_HOST}/faq`))
  assert.notEqual(www.status, 308)
  assert.equal(www.headers.get('location'), null)

  const preview = await proxy(request('https://leprechaun-swap-git-main.vercel.app/faq', { headers: { host: 'leprechaun-swap-git-main.vercel.app' } }))
  assert.notEqual(preview.status, 308)
  assert.equal(preview.headers.get('location'), null)

  const local = await proxy(request('http://localhost:3000/faq', { headers: { host: 'localhost:3000' } }))
  assert.notEqual(local.status, 308)
  assert.equal(local.headers.get('location'), null)
})

test('next.config apex redirects skip /.well-known/nostr.json and keep www as the canonical host', () => {
  const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8')
  assert.match(config, /value: 'leprechaunswap.io'/)
  assert.match(config, /well-known\/nostr/)
  assert.match(config, /https:\/\/\$\{PRIMARY_HOST\}/)
})
