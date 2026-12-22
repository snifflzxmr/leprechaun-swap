import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { themeInitScript } from '../src/lib/theme-init.ts'
import { resolveLookup } from '../src/lib/swap-status-model.ts'

const layout = readFileSync(new URL('../src/app/layout.tsx', import.meta.url), 'utf8')
const csp = readFileSync(new URL('../src/lib/security-headers.ts', import.meta.url), 'utf8')

test('theme script defaults to forest and keeps a saved choice', () => {
  assert.match(themeInitScript, /localStorage\.getItem\('theme'\)/)
  assert.match(themeInitScript, /classList\.remove\('light','dark','plasma','tor','monero','cannabis','psilocybin'\)/)
  assert.match(themeInitScript, /'plasma'/)
  assert.match(themeInitScript, /'tor'/)
  assert.match(themeInitScript, /'monero'/)
  assert.match(themeInitScript, /'cannabis'/)
  assert.match(themeInitScript, /'psilocybin'/)
  assert.match(themeInitScript, /colorScheme/)
  assert.equal(themeInitScript.includes('nonce'), false)
  assert.equal(themeInitScript.includes('prefers-color-scheme'), false)
})

test('the root layout boots that script and remembers a choice via next-themes', () => {
  assert.match(layout, /id="theme-init"/)
  assert.match(layout, /defaultTheme="dark"/)
  assert.match(layout, /enableSystem=\{false\}/)
  assert.match(layout, /storageKey="theme"/)
  assert.match(layout, /'cannabis'/)
  assert.match(layout, /'psilocybin'/)
  assert.equal(layout.includes('disableTransitionOnChange'), false)
})

test('the theme work does not loosen the content security policy', () => {
  assert.match(csp, /script-src/)
  assert.match(csp, /'nonce-\$\{nonce\}'/)
  assert.match(csp, /strict-dynamic/)
  assert.equal(csp.includes('script-src *'), false)
  assert.match(csp, /unsafe-inline/)
  assert.equal(csp.includes('attribution-reporting'), false)
  assert.equal(csp.includes('Cross-Origin-Embedder-Policy'), false)
})

function applyTheme(options: { hostname: string; userAgent: string; rtc?: boolean; saved?: string | null; dark?: boolean }) {
  const store: Record<string, string> = {}
  if (options.saved) store.theme = options.saved
  const classes = new Set<string>()
  const context = vm.createContext({
    location: { hostname: options.hostname },
    navigator: { userAgent: options.userAgent },
    localStorage: {
      getItem: (key: string) => (key in store ? store[key] : null),
      setItem: (key: string, value: string) => {
        store[key] = value
      }
    },
    matchMedia: () => ({ matches: !!options.dark }),
    document: {
      documentElement: {
        classList: {
          remove: (...names: string[]) => names.forEach(name => classes.delete(name)),
          add: (name: string) => classes.add(name)
        },
        style: {} as { colorScheme?: string }
      }
    },
    window: {
      RTCPeerConnection: options.rtc ? function RTCPeerConnection() {} : undefined,
      webkitRTCPeerConnection: undefined,
      mozRTCPeerConnection: undefined
    }
  })
  vm.runInContext(themeInitScript, context)
  return { classes: [...classes], saved: store.theme ?? null, colorScheme: context.document.documentElement.style.colorScheme }
}

const firefox = 'Mozilla/5.0 (Windows NT 10.0; rv:128.0) Gecko/20100101 Firefox/128.0'
const chrome = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'

test('an onion host with no saved theme starts on Tor and stores that choice', () => {
  const result = applyTheme({ hostname: 'example.onion', userAgent: chrome, rtc: true })
  assert.deepEqual(result.classes, ['tor'])
  assert.equal(result.saved, 'tor')
  assert.equal(result.colorScheme, 'dark')
})

test('a saved forest theme wins on Tor Browser', () => {
  const result = applyTheme({ hostname: 'www.leprechaunswap.io', userAgent: firefox, rtc: false, saved: 'dark' })
  assert.deepEqual(result.classes, ['dark'])
  assert.equal(result.saved, 'dark')
})

test('clearnet with no choice uses the forest theme even when the OS is light', () => {
  const result = applyTheme({ hostname: 'www.leprechaunswap.io', userAgent: chrome, rtc: true, dark: false })
  assert.deepEqual(result.classes, ['dark'])
  assert.equal(result.saved, null)
  assert.equal(result.colorScheme, 'dark')
})

test('a saved cannabis theme is kept', () => {
  const result = applyTheme({ hostname: 'www.leprechaunswap.io', userAgent: chrome, rtc: true, saved: 'cannabis' })
  assert.deepEqual(result.classes, ['cannabis'])
  assert.equal(result.saved, 'cannabis')
  assert.equal(result.colorScheme, 'dark')
})

test('a saved psilocybin theme is kept', () => {
  const result = applyTheme({ hostname: 'www.leprechaunswap.io', userAgent: chrome, rtc: true, saved: 'psilocybin' })
  assert.deepEqual(result.classes, ['psilocybin'])
  assert.equal(result.saved, 'psilocybin')
  assert.equal(result.colorScheme, 'dark')
})

test('a saved light theme is rewritten to forest', () => {
  const result = applyTheme({ hostname: 'www.leprechaunswap.io', userAgent: chrome, rtc: true, saved: 'light', dark: false })
  assert.deepEqual(result.classes, ['dark'])
  assert.equal(result.saved, 'dark')
  assert.equal(result.colorScheme, 'dark')
})

test('a short non-hash on auto is a format error, not a private lookup', () => {
  assert.deepEqual(resolveLookup('not-a-hash', 'auto'), { kind: 'invalid' })
  assert.equal(resolveLookup('not-a-hash', 'private').kind, 'private')
})
