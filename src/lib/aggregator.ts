import { USwapConfig } from '@tcswap/helpers'
import { AppConfig } from '@/config'

// The browser never calls the aggregator directly. Quotes, tracking, and
// balances go to this origin, and src/app/api/aggregator attaches the API key.
// The SDK builds `new URL(...)`, so the base has to be absolute.
export function aggregatorBaseUrl() {
  const origin = typeof window === 'undefined' ? AppConfig.baseUrl : window.location.origin
  return `${origin.replace(/\/$/, '')}/api/aggregator`
}

export function ensureAggregatorClient() {
  USwapConfig.setEnv('apiUrl', aggregatorBaseUrl())
}
