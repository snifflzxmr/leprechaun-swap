import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { splitQuoteBodies, stripSiteAffiliateQuery } from '../src/lib/affiliate.ts'
import { safeBannerHref } from '../src/lib/banner.ts'
import { clientIp, hashRateLimitKey } from '../src/lib/client-ip.ts'
import { jsonForInlineScript } from '../src/lib/json-script.ts'
import { addressesMatch, quoteAddressMismatch } from '../src/lib/quote-address.ts'
import { contentSecurityPolicy, documentSecurityHeaders } from '../src/lib/security-headers.ts'
import { isAllowedSolanaRpc } from '../src/lib/solana-rpc.ts'
import { isForbiddenUpstream } from '../src/lib/upstream.ts'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('site-key quotes drop a client affiliate and keep the per-protocol split', () => {
  const previous = {
    AFFILIATE_THOR_NAME: process.env.AFFILIATE_THOR_NAME,
    AFFILIATE_THOR_BPS: process.env.AFFILIATE_THOR_BPS,
    AFFILIATE_MAYA_NAME: process.env.AFFILIATE_MAYA_NAME,
    AFFILIATE_MAYA_BPS: process.env.AFFILIATE_MAYA_BPS
  }
  process.env.AFFILIATE_THOR_NAME = 'thorname'
  process.env.AFFILIATE_THOR_BPS = '5'
  process.env.AFFILIATE_MAYA_NAME = 'mayaname'
  process.env.AFFILIATE_MAYA_BPS = '5'

  try {
    const bodies = splitQuoteBodies(
      {
        sellAsset: 'BTC.BTC',
        buyAsset: 'ETH.ETH',
        sellAmount: '1',
        affiliate: 'attacker',
        affiliateFee: 1000,
        providers: ['THORCHAIN', 'MAYACHAIN', 'THORCHAIN_STREAMING']
      },
      true
    ) as Array<Record<string, unknown>>

    assert.equal(bodies.length, 2)
    const thor = bodies.find(body => (body.providers as string[]).includes('THORCHAIN'))
    const maya = bodies.find(body => (body.providers as string[]).includes('MAYACHAIN'))
    assert.deepEqual(thor?.providers, ['THORCHAIN', 'THORCHAIN_STREAMING'])
    assert.equal(thor?.affiliate, 'thorname')
    assert.equal(thor?.affiliateFee, 5)
    assert.equal(maya?.affiliate, 'mayaname')
    assert.equal(maya?.affiliateFee, 5)
    assert.equal(JSON.stringify(bodies).includes('attacker'), false)

    const houdini = splitQuoteBodies({ affiliate: 'attacker', affiliateFee: 50, providers: ['HOUDINI'] }, true) as Array<Record<string, unknown>>
    assert.equal(houdini.length, 1)
    assert.equal('affiliate' in houdini[0], false)
    assert.equal('affiliateFee' in houdini[0], false)

    const untouched = splitQuoteBodies({ affiliate: 'embedder', affiliateFee: 10, providers: ['THORCHAIN'] }, false) as Array<Record<string, unknown>>
    assert.equal(untouched[0].affiliate, 'embedder')
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})

test('client ip ignores a forged Cloudflare header', () => {
  const headers = new Headers({
    'cf-connecting-ip': '1.2.3.4',
    'x-forwarded-for': '5.6.7.8, 9.9.9.9',
    'x-vercel-forwarded-for': '203.0.113.5, 10.0.0.1',
    'x-real-ip': '203.0.113.9'
  })
  assert.equal(clientIp(headers), '203.0.113.5')
  assert.equal(clientIp(new Headers({ 'x-real-ip': '198.51.100.4', 'cf-connecting-ip': '1.1.1.1' })), '198.51.100.4')
  assert.equal(clientIp(new Headers({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '8.8.8.8' })), 'unknown')
})

test('rate limit keys are a salted hash, not the address', () => {
  const ip = '203.0.113.9'
  const key = hashRateLimitKey(ip)
  assert.equal(key.includes(ip), false)
  assert.equal(key, hashRateLimitKey(ip))
  assert.notEqual(key, hashRateLimitKey('203.0.113.10'))
  assert.equal(key.length, 64)
})

test('quote destination and refund must match what the user submitted', () => {
  const evm = '0x52908400098527886E0F7030069857D2E4169EE7'
  assert.equal(addressesMatch(evm, evm.toLowerCase()), true)
  assert.equal(addressesMatch('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', 'BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4'), true)
  assert.equal(addressesMatch('bitcoincash:qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a', 'qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a'), true)

  const sol = '7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV'
  assert.equal(addressesMatch(sol, sol.toLowerCase()), false)

  assert.equal(
    quoteAddressMismatch({
      submittedDestination: evm,
      destinationAddress: evm.toLowerCase(),
      memo: `=:ETH.ETH:${evm}:0/1/0`
    }),
    null
  )
  assert.equal(
    quoteAddressMismatch({
      submittedDestination: evm,
      destinationAddress: evm,
      memo: '=:ETH.ETH:0x0000000000000000000000000000000000000001:0/1/0'
    }),
    'destination'
  )
  assert.equal(
    quoteAddressMismatch({
      submittedDestination: evm,
      submittedRefund: 'bc1qrefundaddressxxxxxxxxxxxxxxxxxxxxxx',
      destinationAddress: evm,
      refundAddress: 'bc1qattackeraddressxxxxxxxxxxxxxxxxxxxxx'
    }),
    'refund'
  )
  assert.equal(quoteAddressMismatch({ submittedDestination: evm, memo: `=<:ETH.ETH:${evm.toLowerCase()}:1/1/0` }), null)
  assert.equal(quoteAddressMismatch({ submittedDestination: evm }), 'destination')
})

test('solana proxy allowlist is the toolbox methods only', () => {
  assert.equal(isAllowedSolanaRpc({ method: 'getBalance' }), true)
  assert.equal(isAllowedSolanaRpc({ method: 'getTokenAccountsByOwner' }), true)
  assert.equal(isAllowedSolanaRpc({ method: 'sendTransaction' }), true)
  assert.equal(isAllowedSolanaRpc([{ method: 'getLatestBlockhash' }, { method: 'getAccountInfo' }]), true)
  assert.equal(isAllowedSolanaRpc({ method: 'getProgramAccounts' }), false)
  assert.equal(isAllowedSolanaRpc([{ method: 'getBalance' }, { method: 'requestAirdrop' }]), false)
  assert.equal(isAllowedSolanaRpc({}), false)
})

test('security headers frame the widget only and do not preload HSTS subdomains', () => {
  const previous = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  try {
    const app = contentSecurityPolicy(false, 'test-nonce')
    const widget = contentSecurityPolicy(true, 'test-nonce')
    const script = app.split(';').map(part => part.trim()).find(part => part.startsWith('script-src ')) || ''
    assert.match(script, /'self' 'nonce-test-nonce' 'strict-dynamic'/)
    assert.match(script, /https:\/\/connect\.trezor\.io/)
    assert.match(script, /https:\/\/app\.chatwoot\.com/)
    assert.match(script, /https:\/\/support\.thorchain\.org/)
    assert.match(script, /'unsafe-inline'/)
    assert.match(script, / https:/)
    assert.equal(script.includes("'unsafe-eval'"), false)
    assert.match(app, /style-src 'self' 'unsafe-inline'/)
    assert.match(app, /frame-ancestors 'none'/)
    assert.equal(widget.includes('frame-ancestors'), false)
    assert.equal(app.includes('hotjar'), false)
    assert.equal(app.includes('googletagmanager'), false)
    assert.equal(app.includes('ads-twitter'), false)
    assert.equal(app.includes('google-analytics'), false)
    assert.match(app, /script-src-attr 'none'/)
    assert.match(app, /connect-src 'self' https: wss: http:\/\/127\.0\.0\.1:21325 http:\/\/127\.0\.0\.1:21328 ws:\/\/127\.0\.0\.1:21335/)

    const appHeaders = Object.fromEntries(documentSecurityHeaders(false, 'test-nonce').map(header => [header.key, header.value]))
    const widgetHeaders = Object.fromEntries(documentSecurityHeaders(true, 'test-nonce').map(header => [header.key, header.value]))
    assert.equal(appHeaders['X-Content-Type-Options'], 'nosniff')
    assert.equal(appHeaders['Referrer-Policy'], 'strict-origin-when-cross-origin')
    assert.equal(appHeaders['X-Frame-Options'], 'DENY')
    assert.equal(widgetHeaders['X-Frame-Options'], undefined)
    assert.equal(appHeaders['Cross-Origin-Resource-Policy'], 'same-origin')
    assert.equal(widgetHeaders['Cross-Origin-Resource-Policy'], undefined)
    assert.equal(appHeaders['Cross-Origin-Embedder-Policy'], undefined)
    assert.equal(appHeaders['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups')
    assert.equal(appHeaders['X-DNS-Prefetch-Control'], 'off')
    assert.match(appHeaders['Permissions-Policy'], /browsing-topics=\(\)/)
    assert.match(appHeaders['Permissions-Policy'], /interest-cohort=\(\)/)
    assert.equal(appHeaders['Permissions-Policy'].includes('attribution-reporting'), false)
    assert.equal(appHeaders['Strict-Transport-Security'], 'max-age=63072000')
    assert.equal(appHeaders['Strict-Transport-Security'].includes('includeSubDomains'), false)
    assert.equal(appHeaders['Strict-Transport-Security'].includes('preload'), false)
  } finally {
    process.env.NODE_ENV = previous
  }
})

test('visit trackers are gone and the privacy page says so', () => {
  const layout = read('../src/app/layout.tsx')
  const swap = read('../src/app/components/swap-page.tsx')
  const privacy = read('../src/app/privacy/page.tsx')
  const widget = read('../public/widget.js')
  const ignore = read('../.gitignore')
  const security = read('../public/.well-known/security.txt')
  const config = read('../src/config.ts')

  assert.equal(/hotjar|6592863|googletagmanager|ads-twitter|gtag|pixelId/i.test(layout + swap + config), false)
  assert.equal(layout.includes('OptionalAnalytics'), false)
  assert.equal(layout.includes('user_id'), false)
  assert.match(privacy, /do not load an analytics tag or an advertising pixel/)
  assert.match(privacy, /salted hash/)
  assert.match(privacy, /Newsletter/)
  assert.equal(/Google Analytics|Twitter pixel|IP anonymization/i.test(privacy), false)
  assert.equal(/hotjar/i.test(privacy), false)
  assert.equal(widget.includes("params.set('apiKey'"), false)
  assert.match(widget, /type: 'apiKey'/)
  assert.match(ignore, /^\.env\.local$/m)
  assert.match(ignore, /^\.env\*\.local$/m)
  assert.match(ignore, /^\.env\.production$/m)
  assert.match(security, /mailto:snifflz@leprechaunswap\.io/)
})

test('inline JSON cannot close a script tag', () => {
  const html = jsonForInlineScript({ name: '</script><script>alert(1)</script>' })
  assert.equal(html.includes('<'), false)
  assert.match(html, /\\u003c/)
})

test('banner links reject script URLs and keep http links', () => {
  assert.equal(safeBannerHref('javascript:alert(1)'), '')
  assert.equal(safeBannerHref('data:text/html,hi'), '')
  assert.equal(safeBannerHref('//evil.example/phish'), '')
  assert.equal(safeBannerHref('/\\evil.example'), '')
  assert.equal(safeBannerHref('/faq'), '/faq')
  assert.equal(safeBannerHref('https://example.com/post'), 'https://example.com/post')
})

test('site-key quotes drop affiliate query params', () => {
  const url = new URL('https://example.com/quote?affiliate=attacker&affiliateFee=1000&sellAsset=BTC.BTC')
  stripSiteAffiliateQuery(url, true)
  assert.equal(url.searchParams.get('affiliate'), null)
  assert.equal(url.searchParams.get('affiliateFee'), null)
  assert.equal(url.searchParams.get('sellAsset'), 'BTC.BTC')

  const embedder = new URL('https://example.com/quote?affiliate=embedder')
  stripSiteAffiliateQuery(embedder, false)
  assert.equal(embedder.searchParams.get('affiliate'), 'embedder')
})

test('upstream fetches refuse metadata hosts and redirects are not a client concern', () => {
  assert.equal(isForbiddenUpstream(new URL('https://api.thorchain.org/v1/quote')), false)
  assert.equal(isForbiddenUpstream(new URL('http://localhost:3002/api/banner')), false)
  assert.equal(isForbiddenUpstream(new URL('http://169.254.169.254/latest/meta-data/')), true)
  assert.equal(isForbiddenUpstream(new URL('http://2852039166/')), true)
  assert.equal(isForbiddenUpstream(new URL('http://metadata.google.internal/')), true)
  assert.equal(isForbiddenUpstream(new URL('file:///etc/passwd')), true)
  const source = read('../src/lib/upstream.ts')
  assert.match(source, /redirect: 'manual'/)
})
