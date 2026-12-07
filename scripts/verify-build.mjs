import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { assertManifestSafe, compareManifests } from './lib/build-manifest.mjs'

const DEFAULT_URL = 'https://www.leprechaunswap.io'
const STRIP = /SECRET|TOKEN|PASSWORD|CREDENTIAL|PRIVATE_KEY|API_KEY|_KEY$/i

function help() {
  return `Usage: scripts/verify-build [--url ${DEFAULT_URL}] [--skip-build] [--compare file] [--check-assets]

Builds this checkout with a deterministic environment, writes public/build-manifest.json,
and diffs it against the live site's /build-manifest.json.

  --skip-build    Use the manifest already written by npm run build
  --compare file  Diff against a local manifest instead of the live site
  --check-assets  Download each live asset and hash the bytes, not only the manifest
  --url origin    Live origin to compare (default ${DEFAULT_URL})
`
}

function parseArgs(argv) {
  const opts = { url: DEFAULT_URL, skipBuild: false, compare: null, checkAssets: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') opts.help = true
    else if (arg === '--skip-build') opts.skipBuild = true
    else if (arg === '--check-assets') opts.checkAssets = true
    else if (arg === '--url') opts.url = argv[++i]
    else if (arg === '--compare') opts.compare = argv[++i]
    else throw new Error(`Unknown argument: ${arg}\n${help()}`)
  }
  if (!opts.url) throw new Error('Missing value for --url')
  if (opts.compare === undefined) throw new Error('Missing value for --compare')
  return opts
}

function gitOut(...args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

function childEnv() {
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (STRIP.test(key)) delete env[key]
  }
  delete env.NEXT_DEPLOYMENT_ID
  delete env.VERCEL_DEPLOYMENT_ID
  delete env.NEXT_HASH_SALT
  delete env.LEPRECHAUN_BUILD_TIME
  delete env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
  env.TZ = 'UTC'
  env.LC_ALL = 'C'
  env.NEXT_TELEMETRY_DISABLED = '1'
  const sha = gitOut('rev-parse', 'HEAD')
  if (/^[0-9a-f]{40}$/i.test(sha)) env.VERCEL_GIT_COMMIT_SHA = sha
  const epoch = gitOut('log', '-1', '--format=%ct')
  if (/^\d+$/.test(epoch)) env.SOURCE_DATE_EPOCH = epoch
  const ref = gitOut('rev-parse', '--abbrev-ref', 'HEAD')
  if (ref && ref !== 'HEAD') env.VERCEL_GIT_COMMIT_REF = ref
  return env
}

function runBuild(env) {
  rmSync(resolve('.next'), { recursive: true, force: true })
  return new Promise((resolvePromise, reject) => {
    const child = spawn('npm', ['run', 'build'], { env, stdio: 'inherit' })
    child.on('exit', code => (code === 0 ? resolvePromise() : reject(new Error(`npm run build exited ${code}`))))
    child.on('error', reject)
  })
}

function readManifest(path) {
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  assertManifestSafe(manifest)
  return manifest
}

async function fetchLive(url) {
  const target = new URL('/build-manifest.json', url.endsWith('/') ? url : `${url}/`)
  const response = await fetch(target, {
    headers: { Accept: 'application/json', 'User-Agent': 'leprechaun-swap-verify' },
    signal: AbortSignal.timeout(20000)
  })
  if (!response.ok) throw new Error(`${target} returned ${response.status}`)
  const manifest = await response.json()
  assertManifestSafe(manifest)
  return { manifest, target }
}

async function hashLiveAsset(origin, path) {
  const target = new URL(path, origin.endsWith('/') ? origin : `${origin}/`)
  const response = await fetch(target, { signal: AbortSignal.timeout(20000) })
  if (!response.ok) return { path, error: `${response.status}` }
  const bytes = Buffer.from(await response.arrayBuffer())
  return { path, sha256: createHash('sha256').update(bytes).digest('hex') }
}

function report(diff, local, other) {
  const lines = []
  lines.push(`Local commit ${local.commit ?? 'unknown'} (${local.assets.length} assets, node ${local.node})`)
  lines.push(`Other commit ${other.commit ?? 'unknown'} (${other.assets.length} assets, node ${other.node})`)
  if (!diff.commitMatches) lines.push('Commits differ. Check out the other commit before comparing bundles.')
  if (local.node !== other.node) lines.push(`Node differs: local ${local.node}, other ${other.node}`)
  if (local.npm !== other.npm) lines.push(`npm differs: local ${local.npm ?? 'unknown'}, other ${other.npm ?? 'unknown'}`)
  if (local.lockfileSha256 !== other.lockfileSha256) lines.push('package-lock.json hashes differ.')
  if (diff.identical) {
    lines.push('Client asset hashes match.')
    return lines
  }
  lines.push(`${diff.changed.length} changed, ${diff.onlyLocal.length} only local, ${diff.onlyLive.length} only in the other manifest.`)
  for (const item of diff.changed.slice(0, 40)) lines.push(`  changed ${item.path}`)
  for (const path of diff.onlyLocal.slice(0, 20)) lines.push(`  only local ${path}`)
  for (const path of diff.onlyLive.slice(0, 20)) lines.push(`  only other ${path}`)
  if (diff.changed.length > 40 || diff.onlyLocal.length > 20 || diff.onlyLive.length > 20) lines.push('  … truncated')
  return lines
}

const opts = parseArgs(process.argv.slice(2))
if (opts.help) {
  process.stdout.write(help())
  process.exit(0)
}

if (!opts.skipBuild) {
  process.stdout.write('Building with TZ=UTC, a cleared deployment id, and no secret environment variables.\n')
  process.stdout.write('Next.js still reads .env files on disk. Remove them to match a clean checkout.\n')
  await runBuild(childEnv())
}

let local
try {
  local = readManifest(resolve('public/build-manifest.json'))
} catch (error) {
  process.stderr.write(`No local manifest. Run npm run build first.\n${error.message}\n`)
  process.exit(1)
}

let other
let origin = null
try {
  if (opts.compare) {
    other = readManifest(resolve(opts.compare))
  } else {
    const live = await fetchLive(opts.url)
    other = live.manifest
    origin = opts.url
    process.stdout.write(`Fetched ${live.target}\n`)
  }
} catch (error) {
  process.stderr.write(`Could not read the manifest to compare.\n${error.message}\n`)
  process.stderr.write('The local manifest is at public/build-manifest.json.\n')
  process.exit(1)
}

const diff = compareManifests(local, other)
for (const line of report(diff, local, other)) process.stdout.write(`${line}\n`)

if (opts.checkAssets && origin) {
  let mismatches = 0
  for (const asset of other.assets) {
    const downloaded = await hashLiveAsset(origin, asset.path)
    if (downloaded.error) {
      mismatches += 1
      process.stdout.write(`  live ${asset.path} returned ${downloaded.error}\n`)
    } else if (downloaded.sha256 !== asset.sha256) {
      mismatches += 1
      process.stdout.write(`  live bytes of ${asset.path} do not match the manifest\n`)
    }
  }
  if (mismatches === 0) process.stdout.write('Downloaded live assets match the live manifest.\n')
  else process.exitCode = 1
}

if (!diff.identical) process.exitCode = 1
