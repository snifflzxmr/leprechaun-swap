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

/**
 * The source URL when GitHub says the repository is public, otherwise null.
 * A failed or rate-limited check leaves the link out.
 */
export async function publicSourceRepo(): Promise<string | null> {
  try {
    const response = await fetch(SOURCE_REPO_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': AppConfig.appName
      },
      next: { revalidate: 86_400 }
    })
    if (!response.ok) return null
    const body = (await response.json()) as { private?: boolean; visibility?: string }
    if (body.private === false && body.visibility === 'public') return SOURCE_REPO_URL
  } catch {
    return null
  }
  return null
}
