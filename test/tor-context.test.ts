import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { torInitScript } from '../src/lib/tor-context.ts'
import { onionHostInitScript } from '../src/lib/onion.ts'

function run(script: string, options: { hostname: string; userAgent: string; rtc?: boolean }) {
  const attrs: Record<string, string> = {}
  const context = vm.createContext({
    location: { hostname: options.hostname },
    navigator: { userAgent: options.userAgent },
    document: { documentElement: { setAttribute: (key: string, value: string) => { attrs[key] = value } } },
    window: {
      RTCPeerConnection: options.rtc ? function RTCPeerConnection() {} : undefined,
      webkitRTCPeerConnection: undefined,
      mozRTCPeerConnection: undefined
    }
  })
  vm.runInContext(script, context)
  return attrs
}

const firefox = 'Mozilla/5.0 (Windows NT 10.0; rv:128.0) Gecko/20100101 Firefox/128.0'
const chrome = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'

test('onion hostname sets both attributes', () => {
  const attrs = run(torInitScript, { hostname: 'example.onion', userAgent: chrome, rtc: true })
  assert.ok('data-onion' in attrs)
  assert.ok('data-tor' in attrs)
})

test('clearnet Chrome is not Tor', () => {
  const attrs = run(torInitScript, { hostname: 'www.leprechaunswap.io', userAgent: chrome, rtc: true })
  assert.deepEqual(attrs, {})
})

test('Firefox with WebRTC is not Tor', () => {
  const attrs = run(torInitScript, { hostname: 'www.leprechaunswap.io', userAgent: firefox, rtc: true })
  assert.deepEqual(attrs, {})
})

test('Firefox without WebRTC is treated as Tor Browser and does not claim the onion site', () => {
  const attrs = run(torInitScript, { hostname: 'www.leprechaunswap.io', userAgent: firefox, rtc: false })
  assert.equal('data-onion' in attrs, false)
  assert.ok('data-tor' in attrs)
})

test('an announced Tor Browser token is enough', () => {
  const attrs = run(torInitScript, { hostname: 'www.leprechaunswap.io', userAgent: 'Mozilla/5.0 Tor Browser', rtc: true })
  assert.ok('data-tor' in attrs)
})

test('the detector does not probe canvas, fonts, WebGL, screen, or timezone', () => {
  const banned = ['canvas', 'webgl', 'font', 'timezone', 'screen', 'plugin', 'hardwareConcurrency', 'AudioContext']
  for (const word of banned) assert.equal(torInitScript.toLowerCase().includes(word.toLowerCase()), false, word)
})

test('the onion head script is the same detector', () => {
  assert.equal(onionHostInitScript, torInitScript)
})

test('the layout boots this script before paint', () => {
  const layout = readFileSync(new URL('../src/app/layout.tsx', import.meta.url), 'utf8')
  assert.match(layout, /torInitScript/)
})
