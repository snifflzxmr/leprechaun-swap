import { PINNED_NODE_VERSION, PINNED_NPM_VERSION } from './build-identity.ts'
import { CANARY_PATH, PGP_FINGERPRINT, PGP_KEY_PATH, WARRANT_CANARY_NEXT_UPDATE_LABEL } from './warrant-canary.ts'

export type VerifyFact = { label: string; value: string; href?: string }
export type VerifyBlock =
  | { type: 'p'; text: string }
  | { type: 'ul' | 'ol'; items: string[] }
  | { type: 'pre'; text: string }
  | { type: 'facts'; rows: VerifyFact[] }

export type VerifySection = { id: string; title: string; blocks: VerifyBlock[] }

type VerifyInput = {
  commit: string | null
  sourceDate: string | null
  sourceUrl: string | null
}

function commands(input: VerifyInput): string {
  const checkout = input.commit ? `git checkout ${input.commit}` : 'git checkout <commit from the footer>'
  const clone = input.sourceUrl
    ? `git clone ${input.sourceUrl}.git\ncd leprechaun-swap\n${checkout}`
    : `# The repository link is omitted until GitHub confirms it is public.\n# From a copy of the source you already have:\n${checkout}`
  return `${clone}
# Node ${PINNED_NODE_VERSION} (see .nvmrc) and npm ${PINNED_NPM_VERSION}
npm ci
export TZ=UTC
export LC_ALL=C
export NEXT_TELEMETRY_DISABLED=1
export SOURCE_DATE_EPOCH="$(git log -1 --format=%ct)"
unset NEXT_DEPLOYMENT_ID
unset NEXT_HASH_SALT
npm run build
scripts/verify-build --skip-build`
}

export function verifySections(input: VerifyInput): VerifySection[] {
  const commit = input.commit
  const short = commit ? commit.slice(0, 7) : null
  const sourceHref = input.sourceUrl && commit ? `${input.sourceUrl}/commit/${commit}` : undefined
  const facts: VerifyFact[] = [
    {
      label: 'Commit',
      value: commit ? `${short} · ${commit}` : 'Not set in this build. On Vercel this value is VERCEL_GIT_COMMIT_SHA.',
      href: sourceHref
    },
    {
      label: 'Source date',
      value: input.sourceDate ?? 'Not set in this build.'
    },
    {
      label: 'Manifest',
      value: '/build-manifest.json',
      href: '/build-manifest.json'
    }
  ]
  if (input.sourceUrl) {
    facts.push({ label: 'Source', value: input.sourceUrl, href: input.sourceUrl })
  } else {
    facts.push({
      label: 'Source',
      value: 'No repository link. GitHub did not confirm that the repository is public, so the link is left out.'
    })
  }

  return [
    {
      id: 'check',
      title: 'What you can check',
      blocks: [
        {
          type: 'p',
          text: 'The browser downloads JavaScript, CSS, fonts, and images. A production build writes [the manifest](/build-manifest.json) with the SHA-256 of each of those files, the commit they came from, and the hash of package-lock.json. It does not list environment variables.'
        },
        {
          type: 'p',
          text: 'Download a file and hash it, or rebuild that commit and compare. scripts/verify-build does the rebuild and the comparison. Pass --check-assets and it also downloads the live files and hashes those bytes, so a manifest that disagrees with the files is visible.'
        }
      ]
    },
    {
      id: 'cannot',
      title: 'What you cannot check',
      blocks: [
        {
          type: 'p',
          text: 'The site is hosted on Vercel. The program that renders pages, answers /api, and applies the per-request security headers runs there. Vercel does not give you that program to hash. Rebuilding it here shows what this source produces. It does not prove the live server is that program.'
        },
        {
          type: 'p',
          text: 'Each HTML response carries a one-time Content-Security-Policy nonce, so the document changes on every request. HTML is not in the manifest. The footer commit is rendered by that server. Treat it as a label. The proof is the file hashes.'
        }
      ]
    },
    {
      id: 'deployment',
      title: 'This deployment',
      blocks: [
        { type: 'facts', rows: facts },
        {
          type: 'p',
          text: input.sourceUrl
            ? 'GitHub currently reports the repository as public, so the commit links to the source. If that stops being true, the link is left out and a public rebuild is not possible.'
            : 'A public rebuild needs the source. This response leaves the link out because the repository was not confirmed public. The commit is still shown. Making the repository public does not require a code change; the next check picks the link up.'
        }
      ]
    },
    {
      id: 'reproduce',
      title: 'Reproduce the client build',
      blocks: [
        {
          type: 'ol',
          items: [
            `Install Node ${PINNED_NODE_VERSION} and npm ${PINNED_NPM_VERSION}. The Node version is pinned in .nvmrc. The manifest records the Node and npm versions of the build you are comparing, and those are the versions to match.`,
            'Check out the commit named above. Install with npm ci so the install follows package-lock.json.',
            'Build with the environment below. The date in the footer is that commit time (SOURCE_DATE_EPOCH), not the clock on the machine, so a second build of the same commit can agree.',
            'Do not export API keys. Next still reads .env, .env.local, and .env.production from disk, and it copies every NEXT_PUBLIC_ value the client reads into the JavaScript. A clean checkout has none of those files. The manifest does not publish the values.'
          ]
        },
        { type: 'pre', text: commands(input) },
        {
          type: 'p',
          text: 'scripts/verify-build with no flags deletes .next and builds again before comparing. --skip-build compares the manifest npm run build just wrote. --compare file diffs against a manifest you downloaded, such as the GitHub Actions artifact, instead of the live site.'
        }
      ]
    },
    {
      id: 'differ',
      title: 'Why two builds can still differ',
      blocks: [
        {
          type: 'ul',
          items: [
            'A different Node version, npm version, or package-lock.json.',
            'NEXT_PUBLIC_ values and .env files. They are baked into the client bundle. A GitHub Actions build of a clean checkout has none. The Vercel project may have public configuration. A hash mismatch can be that configuration.',
            'NEXT_DEPLOYMENT_ID and NEXT_HASH_SALT. Vercel can set the deployment id, and Next then stamps asset URLs with it. The script clears both. A file built on Vercel can still contain the Vercel id, because a deployment id in next.config that disagreed with it would fail the build.',
            'The server-action key. Next normally invents a new one every build, and the language switcher embeds an id salted with it, which changes the JavaScript. This build derives the key from the commit so the id can match. The key is not a password and is not in the manifest. Anyone with the commit can recompute it. The action only stores the language cookie.',
            'A leftover .next directory. The script deletes it. An incremental build is not a clean build.',
            'Fonts fetched by next/font, if the font file at the source changes.',
            'The manifest file itself, which is not in its own hash list.',
            'The server output under .next/server, including preview-mode keys Next generates at random. Those files are not client assets and are not in the manifest.'
          ]
        }
      ]
    },
    {
      id: 'actions',
      title: 'A third build',
      blocks: [
        {
          type: 'p',
          text: 'GitHub Actions builds every push with the pinned Node version and uploads build-manifest.json as an artifact. A push to main also attaches that file to a release tagged verify-<commit>. Compare that artifact to your own rebuild, and either of them to the live manifest. The artifact is another client build. It is not a copy of the program running on Vercel.'
        }
      ]
    },
    {
      id: 'canary',
      title: 'Warrant canary',
      blocks: [
        {
          type: 'p',
          text: `The client-file check above is separate from the warrant canary. The clearsigned statement is [canary.txt](${CANARY_PATH}). The public key is [pgp-key.txt](${PGP_KEY_PATH}), fingerprint ${PGP_FINGERPRINT}. It is re-signed monthly. The next update is on or before ${WARRANT_CANARY_NEXT_UPDATE_LABEL}. The statement and the GnuPG commands are on [Proof of privacy](/privacy-proof#canary).`
        }
      ]
    }
  ]
}

export function verifyMarkdown(input: VerifyInput): string {
  const lines = ['# Verify this build — Leprechaun Swap', '']
  lines.push('How to check the client files this site serves, and what that check cannot prove.')
  lines.push('')
  for (const section of verifySections(input)) {
    lines.push(`## ${section.title}`, '')
    for (const block of section.blocks) {
      if (block.type === 'p') lines.push(block.text, '')
      else if (block.type === 'ul' || block.type === 'ol') {
        block.items.forEach((item, index) => {
          const marker = block.type === 'ol' ? `${index + 1}.` : '-'
          lines.push(`${marker} ${item}`)
        })
        lines.push('')
      } else if (block.type === 'pre') lines.push('```bash', block.text, '```', '')
      else if (block.type === 'facts') {
        for (const row of block.rows) {
          const value = row.href ? `[${row.value}](${row.href})` : row.value
          lines.push(`- ${row.label}: ${value}`)
        }
        lines.push('')
      }
    }
  }
  return lines.join('\n')
}
