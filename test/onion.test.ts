import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { hostnameIsOnion, ONION_HOST_DEFAULT, onionHost, onionOrigin, onionUrl } from '../src/lib/onion.ts'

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
