import { AppConfig } from '@/config'

// The git repository for this interface. Shown on the proof page only after a
// live check confirms it is public. A private repository, or a failed check, leaves the link out.
export const SOURCE_REPO_URL = 'https://github.com/snifflzxmr/leprechaun-swap'
const SOURCE_REPO_API = 'https://api.github.com/repos/snifflzxmr/leprechaun-swap'

export type DeploymentBuild = {
  commit: string | null
  ref: string | null
  builtAt: string | null
}

/** Commit and build time from the deploy environment. Missing values stay null. */
export function deploymentBuild(env?: Record<string, string | undefined>): DeploymentBuild {
  // Direct `process.env.NAME` reads so Next can inline the build-time values.
  const commit = (env ? env.VERCEL_GIT_COMMIT_SHA : process.env.VERCEL_GIT_COMMIT_SHA)?.trim() || null
  const ref = (env ? env.VERCEL_GIT_COMMIT_REF : process.env.VERCEL_GIT_COMMIT_REF)?.trim() || null
  const builtAt = (env ? env.LEPRECHAUN_BUILD_TIME : process.env.LEPRECHAUN_BUILD_TIME)?.trim() || null
  return { commit, ref, builtAt }
}

export function shortCommit(commit: string): string {
  return commit.slice(0, 12)
}

const SOURCE_OK_MS = 24 * 60 * 60 * 1000
const SOURCE_MISS_MS = 5 * 60 * 1000
let sourceCache: { expires: number; value: string | null } | undefined

async function queryPublicSourceRepo(): Promise<string | null> {
  try {
    const response = await fetch(SOURCE_REPO_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': AppConfig.appName
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(2500)
    })
    if (!response.ok) return null
    const body = (await response.json()) as { private?: boolean; visibility?: string }
    if (body.private === false && body.visibility === 'public') return SOURCE_REPO_URL
  } catch {
    return null
  }
  return null
}

/**
 * The source URL when GitHub says the repository is public, otherwise null.
 * A failed, rate-limited, or private response leaves the link out.
 * SOURCE_REPO_PUBLIC=false forces the link off without calling GitHub.
 * The result is cached in this process so a page view does not wait on GitHub again.
 */
export async function publicSourceRepo(): Promise<string | null> {
  if (process.env.SOURCE_REPO_PUBLIC === 'false') return null
  const now = Date.now()
  if (sourceCache && sourceCache.expires > now) return sourceCache.value
  const value = await queryPublicSourceRepo()
  sourceCache = { expires: now + (value ? SOURCE_OK_MS : SOURCE_MISS_MS), value }
  return value
}
