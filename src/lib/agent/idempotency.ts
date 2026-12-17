import { createHash, randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { apiError } from '@/lib/api-error'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'

// In-memory store, same single-instance trade-off as src/lib/rate-limit.ts.
// Keys last one hour or until restart. The client-supplied Idempotency-Key is
// hashed with a process-local salt so a key that is itself an email or other
// identifier is not kept as plain text. The salt is never logged.
const salt = randomBytes(16)

const TTL_MS = 60 * 60 * 1000
const MAX_KEYS = 10_000
const MAX_KEY_LENGTH = 255

const stored = new Map<string, { status: number; body: unknown; expires: number }>()

function storedKey(scope: string, key: string) {
  return createHash('sha256').update(salt).update(scope).update('\0').update(key).digest('hex')
}

function sweep(now: number) {
  for (const [key, entry] of stored) {
    if (entry.expires <= now) stored.delete(key)
  }
}

/**
 * Repeats of a request with the same Idempotency-Key replay the original JSON
 * response (marked `Idempotency-Replayed: true`) instead of re-executing.
 * 429/5xx outcomes are never cached so retries can succeed.
 */
export function withIdempotency(scope: string, handler: (req: NextRequest) => Promise<Response>) {
  return async (req: NextRequest): Promise<Response> => {
    const key = req.headers.get('idempotency-key')?.trim()
    if (!key) return handler(req)
    if (key.length > MAX_KEY_LENGTH) {
      return apiError(
        400,
        'invalid_idempotency_key',
        'Invalid Idempotency-Key',
        `The Idempotency-Key header must be at most ${MAX_KEY_LENGTH} characters.`
      )
    }

    const now = Date.now()
    if (stored.size > MAX_KEYS) sweep(now)

    const mapKey = storedKey(scope, key)
    const cached = stored.get(mapKey)
    if (cached && cached.expires > now) {
      return NextResponse.json(cached.body, {
        status: cached.status,
        headers: { 'Idempotency-Replayed': 'true', ...NO_STORE_HEADERS }
      })
    }

    const res = await handler(req)
    if (res.status !== 429 && res.status < 500) {
      const body = await res
        .clone()
        .json()
        .catch(() => undefined)
      if (body !== undefined) stored.set(mapKey, { status: res.status, body, expires: now + TTL_MS })
    }
    return res
  }
}
