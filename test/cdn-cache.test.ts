import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { GET as aggregatorGet, POST as aggregatorPost } from '../src/app/api/aggregator/[...path]/route.ts'
import { GET as alertsGet, POST as alertsPost } from '../src/app/api/v1/alerts/route.ts'
import { GET as bannerGet } from '../src/app/api/banner/route.ts'
import { GET as bannerIconGet } from '../src/app/api/banner/icon/route.ts'
import { GET as memolessGet, POST as memolessPost } from '../src/app/api/memoless/[...path]/route.ts'
import { GET as healthGet } from '../src/app/api/network/health/route.ts'
import { GET as poolsGet, POST as poolsPost } from '../src/app/api/v1/pools/route.ts'
import { GET as rescueGet, POST as rescuePost } from '../src/app/api/rescue/route.ts'
import { GET as solanaGet } from '../src/app/api/solana/route.ts'
import { GET as timeMachineGet } from '../src/app/api/time-machine/route.ts'
import { GET as trackGet } from '../src/app/api/track/[hash]/route.ts'
import { GET as xmrPriceGet } from '../src/app/api/xmr-price/route.ts'
import { GET as xmrFlagGet } from '../src/app/api/xmr-swaps/route.ts'
import { GET as xmrQuoteGet, POST as xmrQuotePost } from '../src/app/api/xmr-swaps/quote/route.ts'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
import { CORE_MCP, coreMcpServerCardResponse, redirectToCoreMcp } from '../src/lib/agent/core-mcp.ts'
import {
  CDN,
  NO_STORE_HEADERS,
  aggregatorCacheHeaders,
  immutableCdnHeaders,
  memolessCacheHeaders,
  publicCdnHeaders,
  type CdnPolicy
} from '../src/lib/cdn-cache.ts'
import { contentSecurityPolicy, documentSecurityHeaders } from '../src/lib/security-headers.ts'
import { proxy } from '../src/proxy.ts'

let hop = 20

function request(path: string, init?: { method?: string; body?: string; headers?: Record<string, string>; origin?: boolean }) {
  hop += 1
  const headers: Record<string, string> = {
    host: 'www.leprechaunswap.io',
    'x-vercel-forwarded-for': `203.0.113.${hop % 200}`,
    ...(init?.origin === false ? {} : { 'sec-fetch-site': 'same-origin' }),
    ...init?.headers
  }
  return new NextRequest(`https://www.leprechaunswap.io${path}`, {
    method: init?.method ?? 'GET',
    headers,
    body: init?.body
  })
}

function assertShared(res: Response, policy: CdnPolicy) {
  const expected = publicCdnHeaders(policy)
  assert.equal(res.headers.get('cache-control'), expected['Cache-Control'])
  assert.equal(res.headers.get('vercel-cdn-cache-control'), expected['Vercel-CDN-Cache-Control'])
  assert.equal((res.headers.get('vary') ?? '').toLowerCase().includes('cookie'), false)
  assert.equal(res.headers.get('set-cookie'), null)
  assert.equal(res.headers.get('cache-control')?.includes('private'), false)
  assert.match(res.headers.get('cache-control') ?? '', /s-maxage=\d+/)
  assert.match(res.headers.get('cache-control') ?? '', /stale-while-revalidate=\d+/)
}

function assertPrivate(res: Response) {
  const cache = res.headers.get('cache-control') ?? ''
  const vercel = res.headers.get('vercel-cdn-cache-control') ?? ''
  assert.match(cache, /no-store/)
  assert.equal(/s-maxage=\d+/.test(cache), false)
  assert.match(vercel, /no-store/)
  assert.equal(/s-maxage=\d+/.test(vercel), false)
  assert.equal((res.headers.get('vary') ?? '').toLowerCase().includes('cookie'), false)
}

async function withFetch(impl: (url: string, init?: RequestInit) => Response | Promise<Response>, run: () => Promise<void>) {
  const original = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    return impl(url, init)
  }) as typeof fetch
  try {
    await run()
  } finally {
    globalThis.fetch = original
  }
}

function json(body: unknown, status = 200, contentType = 'application/json') {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': contentType } })
}

test('public cache headers are shared and private headers are no-store', () => {
  for (const policy of Object.values(CDN)) {
    const headers = publicCdnHeaders(policy)
    assert.match(headers['Cache-Control'], new RegExp(`s-maxage=${policy.sMaxAge}`))
    assert.match(headers['Cache-Control'], new RegExp(`stale-while-revalidate=${policy.swr}`))
    assert.match(headers['Vercel-CDN-Cache-Control'], new RegExp(`s-maxage=${policy.sMaxAge}`))
    assert.equal(headers['Cache-Control'].includes('no-store'), false)
    assert.equal('Vary' in headers, false)
  }
  assert.match(NO_STORE_HEADERS['Cache-Control'], /private, no-store/)
  assert.match(NO_STORE_HEADERS['Vercel-CDN-Cache-Control'], /private, no-store/)
  assert.match(immutableCdnHeaders()['Cache-Control'], /s-maxage=31536000/)
  assert.match(immutableCdnHeaders()['Vercel-CDN-Cache-Control'], /s-maxage=31536000/)

  assert.equal(
    aggregatorCacheHeaders({ method: 'GET', path: ['tokens'], status: 200, searchParams: new URLSearchParams(), callerKey: false })['Cache-Control'],
    publicCdnHeaders(CDN.tokenCatalog)['Cache-Control']
  )
  assert.match(
    aggregatorCacheHeaders({
      method: 'GET',
      path: ['balance'],
      status: 200,
      searchParams: new URLSearchParams('address=bc1qexample'),
      callerKey: false
    })['Cache-Control'],
    /no-store/
  )
  assert.match(
    aggregatorCacheHeaders({ method: 'POST', path: ['quote'], status: 200, searchParams: new URLSearchParams(), callerKey: false })['Cache-Control'],
    /no-store/
  )
  assert.match(memolessCacheHeaders('GET', ['assets'], 200)['Cache-Control'], /s-maxage=/)
  assert.match(memolessCacheHeaders('POST', ['register'], 200)['Cache-Control'], /no-store/)
  assert.match(
    aggregatorCacheHeaders({ method: 'GET', path: ['tokens'], status: 502, searchParams: new URLSearchParams(), callerKey: false })['Cache-Control'],
    /no-store/
  )
  assert.match(
    aggregatorCacheHeaders({ method: 'GET', path: ['providers'], status: 200, searchParams: new URLSearchParams(), callerKey: true })['Cache-Control'],
    /no-store/
  )
})

test('security headers stay on cached discovery and HTML stays uncached', async () => {
  const policy = contentSecurityPolicy(false, 'abc')
  assert.match(policy, /default-src 'self'/)
  assert.match(policy, /frame-ancestors 'none'/)
  assert.match(policy, /upgrade-insecure-requests/)
  const served = Object.fromEntries(documentSecurityHeaders(false, 'abc').map(header => [header.key, header.value]))
  assert.equal(served['Strict-Transport-Security'], 'max-age=63072000')
  assert.equal(served['Strict-Transport-Security'].includes('includeSubDomains'), false)

  const discovery = await proxy(request('/llms.txt'))
  assert.equal(discovery.status, 200)
  assertShared(discovery, CDN.discovery)
  assert.equal(discovery.headers.get('strict-transport-security'), 'max-age=63072000')
  assert.match(discovery.headers.get('content-security-policy') ?? '', /default-src 'self'/)
  assert.equal(discovery.headers.get('x-frame-options'), 'DENY')
  assert.equal(discovery.headers.get('x-content-type-options'), 'nosniff')

  const home = await proxy(request('/'))
  assert.equal((home.headers.get('cache-control') ?? '').includes('s-maxage'), false)
  assert.match(home.headers.get('content-security-policy') ?? '', /nonce-/)

  const agent = await proxy(request('/?mode=agent', { headers: { accept: 'application/json' } }))
  assertPrivate(agent)
  assert.match(agent.headers.get('vary') ?? '', /Accept/)
})

test('catalogues and public reads are cached and orders, quotes, and lookups are not', async () => {
  await withFetch(() => new Response('no', { status: 500 }), async () => {
    const miss = await xmrPriceGet(request('/api/xmr-price'))
    assert.equal(miss.status, 200)
    assertPrivate(miss)
  })

  await withFetch(url => {
    if (url.includes('api.kyc.rip')) {
      return json([
        { ticker: 'btc', network: 'Mainnet', name: 'Bitcoin' },
        { ticker: 'zec', network: 'Mainnet', name: 'Zcash' }
      ])
    }
    if (url.includes('/v2/pools')) {
      return json([
        { asset: 'BTC.BTC', status: 'available', runeDepth: '100000000000', assetPriceUSD: '60000' },
        { asset: 'ZEC.ZEC', status: 'available', runeDepth: '100000000000', assetPriceUSD: '40' }
      ])
    }
    if (url.includes('/v2/stats')) return json({ runePriceUSD: '5' })
    if (url.includes('/inbound_addresses')) return json([{ chain: 'BTC', halted: false }])
    if (url.includes('/mimir')) return json({})
    if (url.includes('/pools')) return json([])
    if (url.includes('/queue')) return json({ swap: 1, outbound: 0 })
    if (url.includes('simple/price')) return json({ monero: { usd: 321.5, usd_24h_change: 1.25 } })
    if (url.includes('market_chart')) return json({ prices: [[1, 300], [2, 321.5]] })
    if (url.includes('/tokens')) {
      return json({
        tokens: [
          { identifier: 'BTC.BTC', ticker: 'BTC', chain: 'BTC' },
          { identifier: 'ZEC.ZEC', ticker: 'ZEC', chain: 'ZEC' }
        ]
      })
    }
    if (url.includes('/banner') && url.includes('icon')) {
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/png' } })
    }
    if (url.includes('server-card.json')) {
      return json({ name: CORE_MCP.name, serverUrl: CORE_MCP.endpoint, tools: [{ name: 'list_pools' }] })
    }
    return json({ ok: true })
  }, async () => {
    const pools = await poolsGet(request('/api/v1/pools'))
    assert.equal(pools.status, 200)
    assertShared(pools, CDN.pools)
    const board = (await pools.json()) as { pools: { asset: string }[] }
    assert.equal(board.pools.some(pool => pool.asset === 'ZEC.ZEC'), false)
    assert.equal(board.pools.some(pool => pool.asset === 'BTC.BTC'), true)
    assertPrivate(await poolsPost(request('/api/v1/pools', { method: 'POST' })))

    const health = await healthGet(request('/api/network/health'))
    assert.equal(health.status, 200)
    assertShared(health, CDN.networkHealth)

    const banner = await bannerGet(request('/api/banner'))
    assert.equal(banner.status, 200)
    assertShared(banner, CDN.banner)

    const icon = await bannerIconGet(request('/api/banner/icon?v=abc123'))
    assert.equal(icon.status, 200)
    assert.equal(icon.headers.get('cache-control'), immutableCdnHeaders()['Cache-Control'])
    assert.equal(icon.headers.get('vercel-cdn-cache-control'), immutableCdnHeaders()['Vercel-CDN-Cache-Control'])
    assert.match(icon.headers.get('content-security-policy') ?? '', /default-src 'none'/)

    const price = await xmrPriceGet(request('/api/xmr-price'))
    assert.equal(price.status, 200)
    assertShared(price, CDN.xmrPrice)

    const flag = await xmrFlagGet(request('/api/xmr-swaps'))
    assert.equal(flag.status, 200)
    assertShared(flag, CDN.xmrFlag)
    assert.deepEqual(await flag.json(), { enabled: false })

    const tokens = await aggregatorGet(request('/api/aggregator/tokens'), { params: Promise.resolve({ path: ['tokens'] }) })
    assert.equal(tokens.status, 200)
    assertShared(tokens, CDN.tokenCatalog)
    const tokenBody = await tokens.text()
    assert.equal(tokenBody.includes('ZEC.ZEC'), false)
    assert.equal(tokenBody.includes('BTC.BTC'), true)

    const keyed = await aggregatorGet(request('/api/aggregator/tokens', { headers: { 'x-api-key': 'embedder-key' } }), {
      params: Promise.resolve({ path: ['tokens'] })
    })
    assertPrivate(keyed)

    const gas = await aggregatorGet(request('/api/aggregator/gas'), { params: Promise.resolve({ path: ['gas'] }) })
    assertShared(gas, CDN.spot)

    const addressed = await aggregatorGet(request('/api/aggregator/price?address=bc1qexample'), {
      params: Promise.resolve({ path: ['price'] })
    })
    assertPrivate(addressed)

    const balance = await aggregatorGet(request('/api/aggregator/balance?chain=BTC&address=bc1qexample'), {
      params: Promise.resolve({ path: ['balance'] })
    })
    assertPrivate(balance)

    const quote = await aggregatorPost(request('/api/aggregator/quote', { method: 'POST', body: '{"sellAsset":"BTC.BTC"}' }), {
      params: Promise.resolve({ path: ['quote'] })
    })
    assertPrivate(quote)

    const memoless = await memolessGet(request('/api/memoless/assets'), { params: Promise.resolve({ path: ['assets'] }) })
    assert.equal(memoless.status, 200)
    assertShared(memoless, CDN.memolessAssets)
    const register = await memolessPost(request('/api/memoless/register', { method: 'POST', body: '{}' }), {
      params: Promise.resolve({ path: ['register'] })
    })
    assertPrivate(register)

    assertShared(await alertsGet(), CDN.alerts)
    assertPrivate(await alertsPost(request('/api/v1/alerts', { method: 'POST', body: 'not-json' })))

    const card = await coreMcpServerCardResponse('GET')
    assert.equal(card.status, 200)
    assertShared(card, CDN.mcpCard)
    const redirect = redirectToCoreMcp()
    assert.equal(redirect.status, 308)
    assertShared(redirect, CDN.mcpRedirect)
  })

  await withFetch(() => json({ name: 'someone-else' }, 200), async () => {
    assertPrivate(await coreMcpServerCardResponse('GET'))
  })

  assertPrivate(await xmrQuoteGet(request('/api/xmr-swaps/quote')))
  assertPrivate(await xmrQuotePost(request('/api/xmr-swaps/quote', { method: 'POST', body: 'not-json' })))
  assertPrivate(await trackGet(request('/api/track/nope'), { params: Promise.resolve({ hash: 'nope' }) }))
  assertPrivate(await rescueGet(request('/api/rescue')))
  assertPrivate(await rescuePost(request('/api/rescue', { method: 'POST', body: 'not-json' })))
  assertPrivate(await solanaGet(request('/api/solana')))
  assertPrivate(await timeMachineGet(request('/api/time-machine')))

  const wired: [string, string][] = [
    ['../src/app/api/private/assets/route.ts', 'publicCdnHeaders(CDN.privateAssets)'],
    ['../src/app/api/private/estimate/route.ts', 'NO_STORE_HEADERS'],
    ['../src/app/api/private/order/route.ts', 'NO_STORE_HEADERS'],
    ['../src/app/api/private/status/route.ts', 'NO_STORE_HEADERS'],
    ['../src/app/api/blockchair/[...path]/route.ts', 'NO_STORE_HEADERS'],
    ['../src/app/api/xmr-swaps/quote/route.ts', 'NO_STORE_HEADERS']
  ]
  for (const [path, needle] of wired) {
    const source = read(path)
    assert.equal(source.includes(needle), true, path)
    if (needle === 'NO_STORE_HEADERS') assert.equal(source.includes('publicCdnHeaders'), false, path)
  }
  assert.equal(read('../src/lib/nojs/html.ts').includes('NO_STORE_HEADERS'), true)

  const cardRoute = read('../src/app/signals/card/route.tsx')
  const dashboard = read('../src/components/signals/signals-dashboard.tsx')
  assert.match(cardRoute, /NO_STORE_HEADERS/)
  assert.equal(dashboard.includes("cache: 'no-store'"), false)
  assert.match(dashboard, /\/api\/signals\/market/)
})
