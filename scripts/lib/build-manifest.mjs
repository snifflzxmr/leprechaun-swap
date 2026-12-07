import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

// Fields the manifest is allowed to carry. Anything else is refused so a build
// cannot grow a place to drop an environment variable.
export const MANIFEST_KEYS = [
  'version',
  'commit',
  'sourceDate',
  'sourceDateEpoch',
  'buildId',
  'node',
  'npm',
  'lockfileSha256',
  'assets'
]
export const ASSET_KEYS = ['path', 'sha256', 'bytes']

const SKIP_NAMES = new Set(['build-manifest.json', '.DS_Store'])
const SECRET_TEXT = /BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-|sk_live_|-----BEGIN /

function walkFiles(root) {
  if (!existsSync(root)) return []
  const files = []
  const visit = dir => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const entry of entries) {
      if (SKIP_NAMES.has(entry.name)) continue
      const abs = join(dir, entry.name)
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) visit(abs)
      else if (entry.isFile()) files.push(abs)
    }
  }
  visit(root)
  return files
}

function sha256(abs) {
  return createHash('sha256').update(readFileSync(abs)).digest('hex')
}

export function assertManifestSafe(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw new Error('Manifest is not an object')
  for (const key of Object.keys(manifest)) {
    if (!MANIFEST_KEYS.includes(key)) throw new Error(`Unexpected manifest field: ${key}`)
  }
  if (manifest.version !== 1) throw new Error('Unsupported manifest version')
  if (manifest.commit != null && !/^[0-9a-f]{40}$/i.test(manifest.commit)) throw new Error('Manifest commit is not a full sha')
  if (!Array.isArray(manifest.assets)) throw new Error('Manifest assets is not a list')
  for (const asset of manifest.assets) {
    if (!asset || typeof asset !== 'object') throw new Error('Asset is not an object')
    for (const key of Object.keys(asset)) {
      if (!ASSET_KEYS.includes(key)) throw new Error(`Unexpected asset field: ${key}`)
    }
    if (typeof asset.path !== 'string' || !asset.path.startsWith('/') || asset.path.includes('..') || asset.path.includes('\\')) {
      throw new Error(`Asset path is not a site path: ${asset.path}`)
    }
    if (/(^|\/)\.env(\.|$)|id_rsa|\.pem$/i.test(asset.path)) throw new Error(`Refusing to publish ${asset.path}`)
    if (typeof asset.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(asset.sha256)) throw new Error(`Bad sha256 for ${asset.path}`)
    if (typeof asset.bytes !== 'number' || asset.bytes < 0) throw new Error(`Bad size for ${asset.path}`)
  }
  if (SECRET_TEXT.test(JSON.stringify(manifest))) throw new Error('Manifest matched a secret pattern')
}

export function collectAssets(root) {
  const assets = []
  const nextStatic = join(root, '.next', 'static')
  for (const abs of walkFiles(nextStatic)) {
    const rel = relative(nextStatic, abs).split('\\').join('/')
    const info = statSync(abs)
    assets.push({ path: `/_next/static/${rel}`, sha256: sha256(abs), bytes: info.size })
  }
  const publicDir = join(root, 'public')
  for (const abs of walkFiles(publicDir)) {
    const rel = relative(publicDir, abs).split('\\').join('/')
    const info = statSync(abs)
    assets.push({ path: `/${rel}`, sha256: sha256(abs), bytes: info.size })
  }
  assets.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  return assets
}

export function npmVersion() {
  // `npm run` puts node_modules/.bin first, and a dependency may ship an `npm`
  // shim there. The version we want is the npm that launched the build.
  const agent = process.env.npm_config_user_agent || ''
  const fromAgent = /^npm\/(\d+\.\d+\.\d+)/.exec(agent)
  if (fromAgent) return fromAgent[1]
  const path = (process.env.PATH || '')
    .split(':')
    .filter(entry => !entry.endsWith(`${sep}node_modules${sep}.bin`) && !entry.endsWith('/node_modules/.bin'))
    .join(':')
  try {
    return execFileSync('npm', ['-v'], { encoding: 'utf8', env: { ...process.env, PATH: path }, stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null
  } catch {
    return null
  }
}

function readIdentity(root) {
  const script = join(root, 'scripts', 'print-identity.ts')
  const out = execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', script], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit']
  })
  return JSON.parse(out)
}

export function createManifest(root) {
  const identity = readIdentity(root)
  const lockfile = join(root, 'package-lock.json')
  const manifest = {
    version: 1,
    commit: identity.commit,
    sourceDate: identity.sourceDate,
    sourceDateEpoch: identity.sourceDateEpoch,
    buildId: identity.buildId,
    node: process.version,
    npm: npmVersion(),
    lockfileSha256: existsSync(lockfile) ? sha256(lockfile) : null,
    assets: collectAssets(root)
  }
  assertManifestSafe(manifest)
  return manifest
}

export function manifestJson(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`
}

function copyBesideStandalone(root, manifestPath) {
  const standalone = join(root, '.next', 'standalone')
  if (!existsSync(standalone)) return
  const visit = dir => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const abs = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules') continue
        visit(abs)
      } else if (entry.name === 'server.js') {
        const publicDir = join(dir, 'public')
        mkdirSync(publicDir, { recursive: true })
        copyFileSync(manifestPath, join(publicDir, 'build-manifest.json'))
      }
    }
  }
  visit(standalone)
}

export function writeManifest(root) {
  const manifest = createManifest(root)
  const target = join(root, 'public', 'build-manifest.json')
  writeFileSync(target, manifestJson(manifest))
  copyBesideStandalone(root, target)
  return manifest
}

export function compareManifests(local, live) {
  const localMap = new Map(local.assets.map(asset => [asset.path, asset.sha256]))
  const liveMap = new Map(live.assets.map(asset => [asset.path, asset.sha256]))
  const onlyLocal = []
  const onlyLive = []
  const changed = []
  for (const [path, hash] of localMap) {
    if (!liveMap.has(path)) onlyLocal.push(path)
    else if (liveMap.get(path) !== hash) changed.push({ path, local: hash, live: liveMap.get(path) })
  }
  for (const path of liveMap.keys()) {
    if (!localMap.has(path)) onlyLive.push(path)
  }
  onlyLocal.sort()
  onlyLive.sort()
  changed.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const commitMatches = local.commit === live.commit
  const identical = commitMatches && onlyLocal.length === 0 && onlyLive.length === 0 && changed.length === 0
  return { identical, commitMatches, onlyLocal, onlyLive, changed }
}
