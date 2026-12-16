import { AppConfig } from '@/config'

const errorContent = {
  'application/json': {
    schema: { $ref: '#/components/schemas/Error' }
  }
}

// Served at /.well-known/openapi.json and /openapi.json via the
// discovery-file registry.
export function buildOpenApiDocument() {
  const openapi = {
    openapi: '3.1.0',
    info: {
      title: 'Leprechaun Swap Public API',
      version: '1.0.0',
      description:
        'Public support endpoints exposed by the Leprechaun Swap web interface. All error responses are JSON objects with a machine-readable code, a human-readable message, and a resolution hint.\n\nVersioning: the API is versioned in the URL path (/api/v1/). The unversioned /api/* paths are stable aliases of the newest major version. Breaking changes ship as a new /api/vN prefix with at least six months of overlap; deprecated endpoints signal retirement with Deprecation and Sunset response headers and are documented on the developer portal.',
      contact: {
        name: 'Leprechaun Swap',
        url: `${AppConfig.baseUrl}/developers`,
        email: AppConfig.supportEmail
      }
    },
    externalDocs: {
      description: 'Leprechaun Swap developer portal',
      url: `${AppConfig.baseUrl}/developers`
    },
    servers: [{ url: AppConfig.baseUrl }],
    // Every endpoint described here is anonymous and rate limited.
    security: [{}],
    paths: {
      '/api/v1/pools': {
        get: {
          summary: 'THORChain pool depth, 24h volume, APR, and chain pauses. No API key and no email.',
          operationId: 'getPoolStats',
          responses: {
            '200': {
              description: 'Pool rows from public Midgard, or from THORNode when Midgard did not answer.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/PoolStats' }
                }
              }
            },
            '405': { description: 'Method not allowed; only GET is supported.', content: errorContent },
            '429': {
              description: 'Rate limit exceeded. Retry after the number of seconds in the Retry-After header.',
              content: errorContent
            },
            '503': { description: 'Midgard and THORNode did not return pools.', content: errorContent }
          }
        }
      },
      '/.well-known/status': {
        get: {
          summary: 'Return discovery endpoint status.',
          operationId: 'getDiscoveryStatus',
          responses: {
            '200': {
              description: 'Discovery endpoint is available.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/DiscoveryStatus' }
                }
              }
            }
          }
        }
      }
    },
    components: {
      schemas: {
        PoolStats: {
          type: 'object',
          description: 'Public THORChain pool statistics. APR and APY are fractions. Amounts are USD. No email and no account.',
          properties: {
            runePriceUsd: { type: ['number', 'null'] },
            totalValueLockedUsd: { type: 'number' },
            volume24hUsd: { type: ['number', 'null'] },
            count: { type: 'integer' },
            midgard: { type: 'boolean' },
            thornode: { type: 'boolean' },
            pausesKnown: { type: 'boolean' },
            note: { type: 'string' },
            chains: { type: 'array', items: { type: 'object' } },
            pools: { type: 'array', items: { type: 'object' } }
          },
          required: ['runePriceUsd', 'totalValueLockedUsd', 'volume24hUsd', 'count', 'pools', 'note']
        },
        DiscoveryStatus: {
          type: 'object',
          description: "Availability of this site's discovery documents, not the health of upstream swap services.",
          properties: {
            status: { type: 'string', const: 'ok', description: 'The discovery endpoint is available.' },
            service: { type: 'string', const: 'thorchain-swap', description: 'Service publishing these discovery documents.' },
            url: { type: 'string', format: 'uri', description: 'Canonical origin of the service.', examples: [AppConfig.baseUrl] }
          },
          required: ['status', 'service', 'url']
        },
        Success: {
          type: 'object',
          properties: {
            success: { type: 'boolean', const: true }
          },
          required: ['success']
        },
        Error: {
          type: 'object',
          description: 'Structured error returned by every non-2xx API response.',
          properties: {
            error: { type: 'string', description: 'Human-readable error message.' },
            code: {
              type: 'string',
              description: 'Machine-readable error code.',
              enum: [
                'invalid_json',
                'invalid_idempotency_key',
                'method_not_allowed',
                'not_found',
                'rate_limited',
                'server_misconfigured',
                'upstream_error'
              ]
            },
            hint: { type: 'string', description: 'Suggested resolution for the caller.' },
            documentation: { type: 'string', format: 'uri', description: 'Link to the developer portal.' }
          },
          required: ['error', 'code', 'hint']
        }
      }
    }
  }

  return openapi
}
