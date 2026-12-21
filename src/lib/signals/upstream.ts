// Server-side public market reads. The browser never calls these hosts.
// No cookies, no visitor headers, no logging.

const RETRY_WAIT_MS = 350

function transient(status: number | null): boolean {
  return status === null || status === 429 || status >= 500
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function readOnce(url: string): Promise<{ body: unknown | null; status: number | null }> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/signals' },
      // Shared across serverless instances. Next.js stores only HTTP 200 bodies.
      next: { revalidate: 60 },
      redirect: 'manual',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000)
    })
    if (!res.ok || (res.status >= 300 && res.status < 400)) return { body: null, status: res.status }
    return { body: (await res.json()) as unknown, status: res.status }
  } catch {
    return { body: null, status: null }
  }
}

/** One retry after a timeout, a 429, or a 5xx. A 404 is not retried. */
export async function readSignalJson(url: string): Promise<unknown | null> {
  const first = await readOnce(url)
  if (first.body !== null) return first.body
  if (!transient(first.status)) return null
  await wait(RETRY_WAIT_MS)
  const second = await readOnce(url)
  return second.body
}

export function paprikaDailyStart(now = Date.now()): string {
  return new Date(now - 360 * 86_400_000).toISOString().slice(0, 10)
}
