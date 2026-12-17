import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { verifyMarkdown } from '../src/lib/verify-copy.ts'
import {
  CANARY_STATEMENT,
  GPG_VERIFY_SNIPPET,
  PGP_FINGERPRINT,
  PGP_FINGERPRINT_COMPACT,
  PGP_KEY_EXPIRES,
  PGP_UID,
  warrantCanaryMarkdown
} from '../src/lib/warrant-canary.ts'

const keyUrl = new URL('../public/.well-known/pgp-key.txt', import.meta.url)
const canaryUrl = new URL('../public/canary.txt', import.meta.url)
const securityUrl = new URL('../public/.well-known/security.txt', import.meta.url)

const KEY_SHA256 = '498384784e3373c6200e96696d619af85b02ed1f0f48c017f6af0d45b5ffe08c'
const CANARY_SHA256 = '1e3ab259430dd58357da43265cdfb2a91d41f273808afd7661f9d731abbc120e'

function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

test('the public key and clearsigned canary are the published bytes', () => {
  const key = readFileSync(keyUrl)
  const canary = readFileSync(canaryUrl)
  assert.equal(sha256(key), KEY_SHA256)
  assert.equal(sha256(canary), CANARY_SHA256)
  assert.equal(key.includes(13), false)
  assert.equal(canary.includes(13), false)
  const keyText = key.toString('utf8')
  const canaryText = canary.toString('utf8')
  assert.ok(keyText.startsWith('-----BEGIN PGP PUBLIC KEY BLOCK-----\n'))
  assert.ok(keyText.endsWith('-----END PGP PUBLIC KEY BLOCK-----\n'))
  assert.ok(canaryText.startsWith('-----BEGIN PGP SIGNED MESSAGE-----\nHash: SHA512\n'))
  assert.ok(canaryText.includes('-----BEGIN PGP SIGNATURE-----\n'))
  assert.ok(canaryText.endsWith('-----END PGP SIGNATURE-----\n'))
  assert.equal(canaryText, CANARY_STATEMENT)
  assert.equal(
    GPG_VERIFY_SNIPPET,
    'curl -s https://www.leprechaunswap.io/.well-known/pgp-key.txt | gpg --import\ncurl -s https://www.leprechaunswap.io/canary.txt | gpg --verify'
  )
})

test('security.txt names the encryption key', () => {
  const security = readFileSync(securityUrl, 'utf8')
  assert.match(security, /^Encryption: https:\/\/www\.leprechaunswap\.io\/\.well-known\/pgp-key\.txt$/m)
  assert.match(security, /^Contact: mailto:snifflz@leprechaunswap\.io$/m)
})

test('the canary signature matches the published key', () => {
  const home = mkdtempSync(join(tmpdir(), 'canary-gpg-'))
  const env = { ...process.env, GNUPGHOME: home }
  try {
    execFileSync('gpg', ['--batch', '--import', fileURLToPath(keyUrl)], { env, encoding: 'utf8' })
    const shown = execFileSync('gpg', ['--batch', '--show-keys', fileURLToPath(keyUrl)], { env, encoding: 'utf8' })
    assert.match(shown, new RegExp(PGP_FINGERPRINT_COMPACT))
    assert.match(shown, new RegExp(PGP_UID.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.match(shown, new RegExp(`expires: ${PGP_KEY_EXPIRES}`))

    const status = execFileSync('gpg', ['--batch', '--status-fd', '1', '--verify', fileURLToPath(canaryUrl)], {
      env,
      encoding: 'utf8'
    })
    assert.match(status, /\[GNUPG:\] GOODSIG/)
    assert.match(status, new RegExp(`\\[GNUPG:\\] VALIDSIG ${PGP_FINGERPRINT_COMPACT}`))
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('the proof pages show the fingerprint, the files, and the verification commands', () => {
  const markdown = warrantCanaryMarkdown()
  assert.ok(markdown.includes(CANARY_STATEMENT))
  assert.ok(markdown.includes(PGP_FINGERPRINT))
  assert.ok(markdown.includes(GPG_VERIFY_SNIPPET))
  assert.match(markdown, /https:\/\/www\.leprechaunswap\.io\/canary\.txt/)
  assert.match(markdown, /https:\/\/www\.leprechaunswap\.io\/\.well-known\/pgp-key\.txt/)

  const verify = verifyMarkdown({ commit: null, sourceDate: null, sourceUrl: null })
  assert.match(verify, /## Warrant canary/)
  assert.ok(verify.includes(PGP_FINGERPRINT))
  assert.match(verify, /\[canary\.txt\]\(\/canary\.txt\)/)
  assert.match(verify, /\[pgp-key\.txt\]\(\/\.well-known\/pgp-key\.txt\)/)
  assert.match(verify, /\/privacy-proof#canary/)
  assert.match(verify, /January 16, 2027/)
  assert.equal(verify.split('snifflzxmr').length, 1)
})
