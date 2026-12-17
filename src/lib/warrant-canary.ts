import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// The signed statement is the file at public/canary.txt. Those bytes are what
// the signature covers. Read them here; do not retype them, reformat them, or
// send them through a translator. The date moves only when a new statement is signed.

export const WARRANT_CANARY_DATE = '2026-12-16'
export const WARRANT_CANARY_DATE_LABEL = 'December 16, 2026'
export const WARRANT_CANARY_NEXT_UPDATE = '2027-01-16'
export const WARRANT_CANARY_NEXT_UPDATE_LABEL = 'January 16, 2027'
export const WARRANT_CANARY_TITLE = 'Warrant canary'

export const PGP_FINGERPRINT = 'E4A3 2E4C 015E 1735 F98A 1EA9 139B 7760 5AB2 4D13'
export const PGP_FINGERPRINT_COMPACT = 'E4A32E4C015E1735F98A1EA9139B77605AB24D13'
export const PGP_UID = 'Leprechaun Swap <snifflz@leprechaunswap.io>'
export const PGP_KEY_EXPIRES = '2028-12-16'
export const CANARY_PATH = '/canary.txt'
export const PGP_KEY_PATH = '/.well-known/pgp-key.txt'

export const GPG_VERIFY_SNIPPET = `curl -s https://www.leprechaunswap.io/.well-known/pgp-key.txt | gpg --import
curl -s https://www.leprechaunswap.io/canary.txt | gpg --verify`

export const CANARY_STATEMENT = readFileSync(join(process.cwd(), 'public', 'canary.txt'), 'utf8')

export function warrantCanaryMarkdown(origin = 'https://www.leprechaunswap.io'): string {
  const statement = CANARY_STATEMENT.endsWith('\n') ? CANARY_STATEMENT : `${CANARY_STATEMENT}\n`
  return `## ${WARRANT_CANARY_TITLE}

Clearsigned by \`${PGP_UID}\`. The statement is re-signed monthly. The next update is on or before ${WARRANT_CANARY_NEXT_UPDATE_LABEL}.

- Fingerprint: \`${PGP_FINGERPRINT}\`
- [Clearsigned canary](${origin}${CANARY_PATH})
- [Public key](${origin}${PGP_KEY_PATH})

\`\`\`
${statement}\`\`\`

Verify the signature:

\`\`\`bash
${GPG_VERIFY_SNIPPET}
\`\`\`
`
}
