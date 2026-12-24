import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'
import { PRIMARY_HOST, SUBDOMAIN_ROUTES } from '@/config'
import { resolveBuildIdentity, serverActionKey } from '@/lib/build-identity'
import { onionOrigin } from '@/lib/onion'
import { baselineSecurityHeaders } from '@/lib/security-headers'

// Commit and source date are fixed for a given commit. A wall-clock timestamp
// here would make every rebuild's server output differ. The server-action key
// is derived from the commit so the id embedded in the client bundle can match
// a rebuild. It is not listed in next.config env, which would ship it to the browser.
const buildIdentity = resolveBuildIdentity()
if (buildIdentity.sourceDateEpoch != null && process.env.SOURCE_DATE_EPOCH == null) {
  process.env.SOURCE_DATE_EPOCH = String(buildIdentity.sourceDateEpoch)
}
process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY = serverActionKey(buildIdentity.commit)

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')
const onion = onionOrigin()
const discoveryLinks = [
  '</.well-known/ard.json>; rel="ard"; type="application/json"',
  '</.well-known/mcp/server-card.json>; rel="mcp-server-card"; type="application/json"',
  '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
  '</openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json"',
  '</auth.md>; rel="service-doc"; type="text/markdown"',
  '</llms.txt>; rel="alternate"; type="text/markdown"',
  '</.well-known/agent-skills/index.json>; rel="describedby"; type="application/json"'
].join(', ')

const nextConfig: NextConfig = {
  output: 'standalone',
  // The signed canary is read from public/canary.txt when the proof page and
  // its markdown twin render. Trace that file into every server bundle.
  outputFileTracingIncludes: {
    '/*': ['./public/canary.txt']
  },
  poweredByHeader: false,
  serverExternalPackages: ['xmr-pay', 'monero-ts', '@neondatabase/serverless'],
  // Next blocks dev assets when the browser host is not localhost. Local checks use 127.0.0.1.
  allowedDevOrigins: ['127.0.0.1'],
  // Stable path under /_next/static. A random id would change every build.
  generateBuildId: async () => buildIdentity.buildId,
  // deploymentId is intentionally unset. Vercel sets NEXT_DEPLOYMENT_ID and
  // refuses a config value that disagrees with it. See the /verify page.
  env: {
    LEPRECHAUN_BUILD_TIME: buildIdentity.sourceDate ?? '',
    VERCEL_GIT_COMMIT_SHA: buildIdentity.commit ?? '',
    VERCEL_GIT_COMMIT_REF: buildIdentity.ref ?? ''
  },
  async headers() {
    return [
      {
        source: '/',
        headers: [
          {
            key: 'Link',
            value: discoveryLinks
          }
        ]
      },
      {
        source: '/build-manifest.json',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }]
      },
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Signal',
            value: 'search=yes, ai-input=yes, ai-train=yes'
          },
          ...baselineSecurityHeaders()
        ]
      },
      // The swap UI must not be framed. /widget is the embed and is excluded.
      // Content-Security-Policy is set per request in src/proxy.ts. A static
      // copy here would be enforced as well, and the nonce policy could not
      // replace it.
      {
        source: '/((?!widget$).*)',
        headers: [{ key: 'X-Frame-Options', value: 'DENY' }]
      },
      // Tor Browser reads Onion-Location and offers its own onion prompt.
      // :path* is filled from the request, so /faq points at the onion /faq.
      // The homepage rule is last: an empty match would otherwise leave ":path*" in the value.
      {
        source: '/:path*',
        headers: [
          {
            key: 'Onion-Location',
            value: `${onion}/:path*`
          }
        ]
      },
      {
        source: '/',
        headers: [
          {
            key: 'Onion-Location',
            value: `${onion}/`
          }
        ]
      }
    ]
  },
  // Predictable aliases for the developer resources, so a name-based guess
  // ("/docs", "/api-docs") lands on the documentation instead of a 404.
  async redirects() {
    const apexHost = [{ type: 'host' as const, value: 'leprechaunswap.io' }]
    return [
      // NIP-05 forbids redirects on /.well-known/nostr.json. Every other apex
      // path still canonicalizes to www, including /api and /_next which the
      // proxy matcher does not see.
      { source: '/', has: apexHost, destination: `https://${PRIMARY_HOST}/`, permanent: true },
      {
        source: '/:path((?!\\.well-known/nostr\\.json$).*)',
        has: apexHost,
        destination: `https://${PRIMARY_HOST}/:path`,
        permanent: true
      },
      { source: '/docs', destination: '/developers', permanent: false },
      { source: '/api-docs', destination: '/developers/api', permanent: false },
      { source: '/documentation', destination: '/developers', permanent: false },
      { source: '/developer', destination: '/developers', permanent: false },
      { source: '/sdk', destination: '/developers/sdks', permanent: false },
      { source: '/sdks', destination: '/developers/sdks', permanent: false },
      { source: '/quickstart', destination: '/developers/quickstart', permanent: false }
    ]
  },
  async rewrites() {
    return {
      beforeFiles: SUBDOMAIN_ROUTES.map(({ host, path }) => ({
        source: '/',
        has: [{ type: 'host', value: host }],
        destination: path
      })),
      afterFiles: [],
      fallback: []
    }
  }
}

export default withNextIntl(nextConfig)
