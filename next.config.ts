import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'
import { SUBDOMAIN_ROUTES } from '@/config'
import { onionOrigin } from '@/lib/onion'
import { baselineSecurityHeaders, documentSecurityHeaders } from '@/lib/security-headers'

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
  poweredByHeader: false,
  // Vercel does not publish a build-time variable. This is captured when `next build` loads the config.
  env: {
    LEPRECHAUN_BUILD_TIME: new Date().toISOString(),
    // Captured when `next build` loads this file, which is when Vercel has set the git SHA.
    VERCEL_GIT_COMMIT_SHA: process.env.VERCEL_GIT_COMMIT_SHA || '',
    VERCEL_GIT_COMMIT_REF: process.env.VERCEL_GIT_COMMIT_REF || ''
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
        source: '/:path*',
        headers: [
          {
            key: 'Content-Signal',
            value: 'search=yes, ai-input=yes, ai-train=yes'
          },
          ...baselineSecurityHeaders()
        ]
      },
      // The swap UI must not be framed. /widget is the embed and is excluded
      // here; a second Content-Security-Policy would intersect with this one
      // and could not loosen frame-ancestors.
      {
        source: '/((?!widget$).*)',
        headers: documentSecurityHeaders(false).filter(header => header.key === 'Content-Security-Policy' || header.key === 'X-Frame-Options')
      },
      {
        source: '/widget',
        headers: documentSecurityHeaders(true).filter(header => header.key === 'Content-Security-Policy')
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
    return [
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
