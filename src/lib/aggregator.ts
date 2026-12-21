import { USwapConfig } from '@tcswap/helpers'
import { AppConfig } from '@/config'

// The browser never calls the aggregator directly. Quotes, tracking, and
// balances go to this origin, and src/app/api/aggregator attaches the API key.
// The SDK builds `new URL(...)`, so the base has to be absolute.
export function aggregatorBaseUrl() {
  const origin = typeof window === 'undefined' ? AppConfig.baseUrl : window.location.origin
  return `${origin.replace(/\/$/, '')}/api/aggregator`
}

// The memoless host sends no CORS header and sets Cross-Origin-Resource-Policy
// to same-origin, so a page on this site cannot read it. The browser calls the
// same-origin proxy; the server is the one that talks to the upstream.
export function memolessBaseUrl() {
  const origin = typeof window === 'undefined' ? AppConfig.baseUrl : window.location.origin
  return `${origin.replace(/\/$/, '')}/api/memoless`
}

export function ensureAggregatorClient() {
  USwapConfig.setEnv('apiUrl', aggregatorBaseUrl())
  USwapConfig.setEnv('memolessApiUrl', memolessBaseUrl())
}
