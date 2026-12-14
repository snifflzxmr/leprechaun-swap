import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { browsingOrigin, hostnameIsOnion, inPagePath, logoHref, ONION_HOST_DEFAULT, onionHost, onionOrigin, onionUrl } from '../src/lib/onion.ts'

const saved = process.env.NEXT_PUBLIC_ONION_HOST

function restoreEnv() {
  if (saved === undefined) delete process.env.NEXT_PUBLIC_ONION_HOST
  else process.env.NEXT_PUBLIC_ONION_HOST = saved
}

test('onion host defaults to the public mirror and builds an http URL', () => {
  delete process.env.NEXT_PUBLIC_ONION_HOST
  try {
    assert.equal(onionHost(), ONION_HOST_DEFAULT)
    assert.equal(onionOrigin(), `http://${ONION_HOST_DEFAULT}`)
    assert.equal(onionUrl('/faq'), `http://${ONION_HOST_DEFAULT}/faq`)
    assert.equal(onionUrl('status'), `http://${ONION_HOST_DEFAULT}/status`)
    assert.equal(onionUrl('/swap', '?x=1'), `http://${ONION_HOST_DEFAULT}/swap?x=1`)
    assert.equal(onionUrl('/swap', 'pair=btc'), `http://${ONION_HOST_DEFAULT}/swap?pair=btc`)
  } finally {
    restoreEnv()
  }
})

test('a valid NEXT_PUBLIC_ONION_HOST overrides the default', () => {
  process.env.NEXT_PUBLIC_ONION_HOST = `HTTP://${ONION_HOST_DEFAULT}/ignored`
  try {
    assert.equal(onionHost(), ONION_HOST_DEFAULT)
    assert.equal(onionUrl('/'), `http://${ONION_HOST_DEFAULT}/`)
  } finally {
    restoreEnv()
  }
})

test('a non-onion override is ignored', () => {
  process.env.NEXT_PUBLIC_ONION_HOST = 'https://example.com'
  try {
    assert.equal(onionHost(), ONION_HOST_DEFAULT)
  } finally {
    restoreEnv()
  }
})

test('hostname check is the .onion suffix only', () => {
  assert.equal(hostnameIsOnion(`${ONION_HOST_DEFAULT}`), true)
  assert.equal(hostnameIsOnion('Example.ONION'), true)
  assert.equal(hostnameIsOnion('www.leprechaunswap.io'), false)
  assert.equal(hostnameIsOnion('onion.example.com'), false)
  assert.equal(hostnameIsOnion(''), false)
})

test('the logo link does not point at the clearnet domain when served on the onion host', () => {
  const href = logoHref(ONION_HOST_DEFAULT)
  assert.equal(href.includes('leprechaunswap.io'), false)
  assert.equal(href, '/')
  assert.equal(logoHref(`HTTP://${ONION_HOST_DEFAULT}/ignored`), '/')
  const header = readFileSync(new URL('../src/components/header/header.tsx', import.meta.url), 'utf8')
  const menu = readFileSync(new URL('../src/components/global-menu/global-menu.tsx', import.meta.url), 'utf8')
  assert.match(header, /href=\{logoHref\(\)\}/)
  assert.match(menu, /href=\{logoHref\(\)\}/)
  assert.equal(header.includes('logoLink'), false)
  assert.equal(menu.includes('logoLink'), false)
  assert.equal(header.includes('leprechaunswap.io'), false)
  assert.equal(menu.includes('leprechaunswap.io'), false)
})

test('in-page and copied links stay on the onion host', () => {
  const clearnet = 'https://www.leprechaunswap.io'
  assert.equal(browsingOrigin(ONION_HOST_DEFAULT, clearnet), `http://${ONION_HOST_DEFAULT}`)
  assert.equal(browsingOrigin(`${ONION_HOST_DEFAULT}, www.leprechaunswap.io`, clearnet), `http://${ONION_HOST_DEFAULT}`)
  assert.equal(browsingOrigin('www.leprechaunswap.io', clearnet), clearnet)
  assert.equal(browsingOrigin('not-this-mirror.onion', clearnet), clearnet)
  assert.equal(browsingOrigin('evil.example', clearnet), clearnet)
  const copied = `${browsingOrigin(ONION_HOST_DEFAULT, clearnet)}/monero?s=live`
  assert.equal(copied.includes('leprechaunswap.io'), false)
  assert.equal(inPagePath(`${clearnet}/faq`, ONION_HOST_DEFAULT), '/faq')
  assert.equal(inPagePath(`${clearnet}/`, ONION_HOST_DEFAULT), '/')
  assert.equal(inPagePath(`http://${ONION_HOST_DEFAULT}/signals`, 'www.leprechaunswap.io'), '/signals')
  assert.equal(inPagePath('https://thorchain.org', ONION_HOST_DEFAULT), null)
  assert.equal(inPagePath('/nojs', ONION_HOST_DEFAULT), '/nojs')
  assert.equal(inPagePath('https://preview.example/phish', ONION_HOST_DEFAULT), null)
})

test('Onion-Location is added beside the existing security headers', () => {
  const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8')
  const security = readFileSync(new URL('../src/lib/security-headers.ts', import.meta.url), 'utf8')
  assert.match(config, /Onion-Location/)
  assert.match(config, /:path\*/)
  assert.match(config, /onionOrigin\(\)/)
  assert.match(security, /upgrade-insecure-requests/)
  assert.match(security, /frame-ancestors 'none'/)
  assert.match(security, /X-Frame-Options/)
})
