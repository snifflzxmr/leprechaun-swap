import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { themeInitScript } from '../src/lib/theme-init.ts'
import { resolveLookup } from '../src/lib/swap-status-model.ts'

const layout = readFileSync(new URL('../src/app/layout.tsx', import.meta.url), 'utf8')
const csp = readFileSync(new URL('../src/lib/security-headers.ts', import.meta.url), 'utf8')

test('theme script follows the system unless a choice is saved', () => {
  assert.match(themeInitScript, /localStorage\.getItem\('theme'\)/)
  assert.match(themeInitScript, /prefers-color-scheme: dark/)
  assert.match(themeInitScript, /classList\.remove\('light','dark','plasma'\)/)
  assert.match(themeInitScript, /'plasma'/)
  assert.match(themeInitScript, /colorScheme/)
  assert.equal(themeInitScript.includes('nonce'), false)
})

test('the root layout boots that script and remembers a choice via next-themes', () => {
  assert.match(layout, /id="theme-init"/)
  assert.match(layout, /defaultTheme="system"/)
  assert.match(layout, /enableSystem/)
  assert.match(layout, /storageKey="theme"/)
  assert.equal(layout.includes('disableTransitionOnChange'), false)
})

test('the theme work does not loosen the content security policy', () => {
  assert.match(csp, /script-src/)
  assert.equal(csp.includes("'nonce-"), false)
  assert.equal(csp.includes('script-src *'), false)
  assert.match(csp, /unsafe-inline/)
})

test('a short non-hash on auto is a format error, not a private lookup', () => {
  assert.deepEqual(resolveLookup('not-a-hash', 'auto'), { kind: 'invalid' })
  assert.equal(resolveLookup('not-a-hash', 'private').kind, 'private')
})
