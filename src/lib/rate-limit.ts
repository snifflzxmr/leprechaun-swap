import { NextRequest } from 'next/server'
import { clientIp, hashRateLimitKey } from '@/lib/client-ip'

const WINDOW_MS = 10 * 60 * 1000
const MAX_TRACKED_CLIENTS = 10_000

const hits = new Map<string, number[]>()

function clientKey(req: NextRequest) {
  return hashRateLimitKey(clientIp(req.headers))
}

function sweep(now: number) {
  for (const [key, timestamps] of hits) {
    if (timestamps[timestamps.length - 1] <= now - WINDOW_MS) hits.delete(key)
  }
}

/**
 * In-memory sliding-window limiter. Keys are salted hashes of the client
 * address, kept at most ten minutes, and never logged. Best-effort per server
 * instance: a second instance, or a restart, has its own salt and counters.
 * A Vercel Firewall rate limit should back this up. Returns seconds to wait
 * when the limit is hit, or null when the request is allowed.
 *
 * Tradeoff: hashing with a process-local salt means the limiter cannot be
 * shared across instances, and many instances make the limit easier to slip
 * past. Truncating the address instead would collide strangers onto one bucket.
 */
export function rateLimit(req: NextRequest, scope: string, limit: number): number | null {
  const now = Date.now()
  if (hits.size > MAX_TRACKED_CLIENTS) sweep(now)

  const key = `${scope}:${clientKey(req)}`
  const recent = (hits.get(key) ?? []).filter(ts => ts > now - WINDOW_MS)

  if (recent.length >= limit) {
    hits.set(key, recent)
    return Math.ceil((recent[0] + WINDOW_MS - now) / 1000)
  }

  recent.push(now)
  hits.set(key, recent)
  return null
}
