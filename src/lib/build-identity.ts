import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

// Pinned in .nvmrc and recorded in the build manifest. The verify page tells
// a reader to use these so a rebuild can match.
export const PINNED_NODE_VERSION = '22.23.5'
export const PINNED_NPM_VERSION = '10.9.9'

const SHA = /^[0-9a-f]{40}$/i
const REPO = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

export type BuildIdentity = {
  commit: string | null
  ref: string | null
  sourceDate: string | null
  sourceDateEpoch: number | null
  buildId: string
}

function git(...args: string[]): string | null {
  try {
    const out = execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    return out || null
  } catch {
    return null
  }
}

export function validCommit(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? ''
  return SHA.test(trimmed) ? trimmed : null
}

/** Commit URL, or null when the repository is not confirmed public or the commit is not a full sha. */
export function sourceCommitUrl(repository: string | null, commit: string | null): string | null {
  if (!repository || !commit) return null
  if (!REPO.test(repository) || !SHA.test(commit)) return null
  return `${repository}/commit/${commit}`
}

function readSourceDateEpoch(): number | null {
  const fromEnv = process.env.SOURCE_DATE_EPOCH?.trim()
  if (fromEnv && /^\d+$/.test(fromEnv)) return Number(fromEnv)
  const fromGit = git('log', '-1', '--format=%ct')
  if (fromGit && /^\d+$/.test(fromGit)) return Number(fromGit)
  return null
}

/**
 * Identity of the source being built. The date is the commit time (or
 * SOURCE_DATE_EPOCH), never the wall clock, so a second build of the same
 * commit can produce the same bytes.
 */
export function resolveBuildIdentity(): BuildIdentity {
  const commit = validCommit(process.env.VERCEL_GIT_COMMIT_SHA) ?? validCommit(git('rev-parse', 'HEAD'))
  const refRaw = process.env.VERCEL_GIT_COMMIT_REF?.trim() || git('rev-parse', '--abbrev-ref', 'HEAD')
  const ref = refRaw && refRaw !== 'HEAD' ? refRaw : null
  const sourceDateEpoch = readSourceDateEpoch()
  const sourceDate = sourceDateEpoch == null ? null : new Date(sourceDateEpoch * 1000).toISOString()
  return {
    commit,
    ref,
    sourceDate,
    sourceDateEpoch,
    buildId: commit ?? 'local'
  }
}

/**
 * AES-256 key for Next's server-action ids. Next otherwise generates a random
 * key per build, and that key salts the id embedded in the client bundle, so
 * the JavaScript cannot match a rebuild. The key is derived from the commit.
 * It is not a secret: anyone with the commit can recompute it. The only server
 * action stores the language cookie. Do not close a secret over in a server
 * action; this key would not hide it.
 */
export function serverActionKey(commit: string | null): string {
  return createHash('sha256').update(`leprechaun-swap server action key\n${commit ?? 'local'}`).digest('base64')
}
