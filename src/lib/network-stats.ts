// Public swap count from the Midgard gateway this app already uses for pool
// prices (see getMidgardRunePrice in src/lib/api.ts). `/v2/stats` `swapCount`
// is the network total, not this site's own volume.

const MIDGARD = 'https://gateway.liquify.com/chain/thorchain_midgard'

export async function getNetworkSwapCount(): Promise<number | null> {
  try {
    const res = await fetch(`${MIDGARD}/v2/stats`, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(4000)
    })
    if (!res.ok) return null

    const data = (await res.json()) as { swapCount?: unknown }
    const count = typeof data.swapCount === 'string' || typeof data.swapCount === 'number' ? Number(data.swapCount) : NaN
    if (!Number.isFinite(count) || count <= 0) return null
    return Math.floor(count)
  } catch {
    return null
  }
}
