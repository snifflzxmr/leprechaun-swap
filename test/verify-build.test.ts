import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { PINNED_NODE_VERSION, resolveBuildIdentity, serverActionKey, sourceCommitUrl } from '../src/lib/build-identity.ts'
import { assertManifestSafe, collectAssets, compareManifests, npmVersion } from '../scripts/lib/build-manifest.mjs'
import { verifyMarkdown, verifySections } from '../src/lib/verify-copy.ts'

const REPO = 'https://github.com/snifflzxmr/leprechaun-swap'
const COMMIT = 'a'.repeat(40)

test('npm version is the npm that launched the build, not a nested shim', () => {
  const previous = process.env.npm_config_user_agent
  process.env.npm_config_user_agent = 'npm/10.9.9 node/v22.23.5 linux x64 workspaces/false'
  try {
    assert.equal(npmVersion(), '10.9.9')
  } finally {
    if (previous == null) delete process.env.npm_config_user_agent
    else process.env.npm_config_user_agent = previous
  }
})

test('the commit link is omitted unless the repository is public and the commit is a full sha', () => {
  assert.equal(sourceCommitUrl(null, COMMIT), null)
  assert.equal(sourceCommitUrl(REPO, null), null)
  assert.equal(sourceCommitUrl(REPO, 'abc'), null)
  assert.equal(sourceCommitUrl('https://evil.example/repo', COMMIT), null)
  assert.equal(sourceCommitUrl(REPO, COMMIT), `${REPO}/commit/${COMMIT}`)
})

test('the server-action key is a stable 32-byte key derived from the commit', () => {
  const key = serverActionKey(COMMIT)
  assert.equal(key, serverActionKey(COMMIT))
  assert.notEqual(key, serverActionKey('b'.repeat(40)))
  assert.equal(Buffer.from(key, 'base64').length, 32)
})

test('build identity uses the git commit, not the wall clock', () => {
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const epoch = execFileSync('git', ['log', '-1', '--format=%ct'], { encoding: 'utf8' }).trim()
  const identity = resolveBuildIdentity()
  assert.equal(identity.commit, sha)
  assert.equal(identity.buildId, sha)
  assert.equal(identity.sourceDateEpoch, Number(epoch))
  assert.equal(identity.sourceDate, new Date(Number(epoch) * 1000).toISOString())
})

test('.nvmrc pins the Node version the verify page names', () => {
  const pinned = readFileSync(new URL('../.nvmrc', import.meta.url), 'utf8').trim()
  assert.equal(pinned, PINNED_NODE_VERSION)
})

test('a manifest cannot grow an environment field or a secret path', () => {
  const sample = {
    version: 1,
    commit: COMMIT,
    sourceDate: '2026-12-07T00:00:00.000Z',
    sourceDateEpoch: 0,
    buildId: COMMIT,
    node: 'v22.23.5',
    npm: '10.9.9',
    lockfileSha256: 'ab'.repeat(32),
    assets: [{ path: '/_next/static/chunks/app.js', sha256: 'cd'.repeat(32), bytes: 4 }]
  }
  assert.doesNotThrow(() => assertManifestSafe(sample))
  assert.throws(() => assertManifestSafe({ ...sample, USWAP_API_KEY: 'secret' }))
  assert.throws(() => assertManifestSafe({ ...sample, assets: [{ path: '/.env', sha256: 'cd'.repeat(32), bytes: 1 }] }))
  assert.throws(() => assertManifestSafe({ ...sample, assets: [{ path: '/keys/id_rsa', sha256: 'cd'.repeat(32), bytes: 1 }] }))
})

test('client asset hashes are collected from the build output and public files, not the manifest itself', () => {
  const root = mkdtempSync(join(tmpdir(), 'verify-build-'))
  try {
    const chunk = join(root, '.next', 'static', 'chunks')
    const pub = join(root, 'public')
    mkdirSync(chunk, { recursive: true })
    mkdirSync(pub, { recursive: true })
    writeFileSync(join(chunk, 'app.js'), 'console.log(1)\n')
    writeFileSync(join(pub, 'logo.txt'), 'mark')
    writeFileSync(join(pub, 'build-manifest.json'), '{"should":"not be hashed"}')
    const assets = collectAssets(root)
    assert.deepEqual(
      assets.map(asset => asset.path),
      ['/_next/static/chunks/app.js', '/logo.txt']
    )
    assert.equal(assets[1].sha256, createHash('sha256').update('mark').digest('hex'))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('two manifests match only when the commit and every asset hash match', () => {
  const asset = { path: '/logo.txt', sha256: 'aa'.repeat(32), bytes: 1 }
  const local = { commit: COMMIT, assets: [asset] }
  assert.equal(compareManifests(local, { commit: COMMIT, assets: [asset] }).identical, true)
  const changed = compareManifests(local, { commit: COMMIT, assets: [{ ...asset, sha256: 'bb'.repeat(32) }] })
  assert.equal(changed.identical, false)
  assert.equal(changed.changed.length, 1)
  const otherCommit = compareManifests(local, { commit: 'b'.repeat(40), assets: [asset] })
  assert.equal(otherCommit.identical, false)
  assert.equal(otherCommit.commitMatches, false)
})

test('the verify page leaves the source link out until the repository is confirmed public', () => {
  const hidden = verifyMarkdown({ commit: COMMIT, sourceDate: '2026-12-07T00:00:00.000Z', sourceUrl: null })
  assert.equal(hidden.split('snifflzxmr').length, 1)
  assert.match(hidden, /not confirmed public/)
  assert.match(hidden, /Vercel does not give you that program/)
  const shown = verifySections({ commit: COMMIT, sourceDate: '2026-12-07T00:00:00.000Z', sourceUrl: REPO })
  const blocks = shown.flatMap(section => section.blocks)
  const facts = blocks.find(block => block.type === 'facts')
  const source = facts?.type === 'facts' ? facts.rows.find(row => row.label === 'Source') : undefined
  const commitRow = facts?.type === 'facts' ? facts.rows.find(row => row.label === 'Commit') : undefined
  assert.equal(source?.href, REPO)
  assert.equal(commitRow?.href, `${REPO}/commit/${COMMIT}`)
  const commands = blocks.find(block => block.type === 'pre')
  const cloneLine = commands?.type === 'pre' ? commands.text.split('\n')[0] : ''
  assert.equal(cloneLine, `git clone ${REPO}.git`)
  const serialized = JSON.stringify(shown)
  assert.equal(serialized.split('USWAP_API_KEY').length, 1)
  assert.equal(serialized.split('NEXT_SERVER_ACTIONS_ENCRYPTION_KEY').length, 1)
})
