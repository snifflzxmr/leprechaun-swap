import { createHash, randomBytes } from 'node:crypto'

/**
 * Client address for the in-memory rate limiter.
 *
 * The site is hosted on Vercel, not Cloudflare. Vercel sets
 * `x-vercel-forwarded-for` and `x-real-ip` from the connection it accepted
 * and replaces a visitor-supplied value. `cf-connecting-ip` is not set by
 * that edge, so a caller can forge it and it is ignored. `x-forwarded-for`
 * is also ignored: off Vercel the left-most hop is attacker-controlled.
 *
 * These headers are only trustworthy while Vercel is the edge. Anywhere else
 * they are absent and every caller shares one bucket. The limiter is
 * best-effort per server instance; a Vercel Firewall rate limit should back it up.
 *
 * `clientIp` returns the raw address. `hashRateLimitKey` is what the limiter
 * stores. The salt lives only in this process and is never logged.
 */

const salt = randomBytes(16)

export function hashRateLimitKey(ip: string): string {
  return createHash('sha256').update(salt).update(ip).digest('hex')
}

export function clientIp(headers: { get(name: string): string | null }): string {
  const vercel = firstHop(headers.get('x-vercel-forwarded-for'))
  if (vercel) return vercel

  const real = headers.get('x-real-ip')?.trim()
  if (real) return real

  return 'unknown'
}

function firstHop(value: string | null): string | undefined {
  if (!value) return undefined
  const hop = value.split(',')[0]?.trim()
  return hop || undefined
}
