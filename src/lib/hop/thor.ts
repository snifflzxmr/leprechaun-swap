// Keyless THORChain quotes from the same public gateway the rest of the app uses.
// The router uses these for a direct pool and for the first leg of a chain.

const GATEWAY = 'https://gateway.liquify.com/chain/thorchain_api'

export const THOR_ASSETS: Record<string, string> = {
  RUNE: 'THOR.RUNE',
  BTC: 'BTC.BTC',
  LTC: 'LTC.LTC',
  ETH: 'ETH.ETH',
  DOGE: 'DOGE.DOGE',
  BCH: 'BCH.BCH',
  DASH: 'DASH.DASH'
}

export const BRIDGE_TICKERS = ['LTC', 'BTC', 'ETH', 'DOGE', 'BCH', 'DASH'] as const

export type ThorQuote = {
  amountOut: number
  slippageBps: number
  etaSeconds: number
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

async function readJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/hop' },
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000)
    })
    if (!res.ok) return null
    return (await res.json()) as unknown
  } catch {
    return null
  }
}

export async function quoteThor(from: string, to: string, amount: number): Promise<ThorQuote | null> {
  const fromAsset = THOR_ASSETS[from.toUpperCase()]
  const toAsset = THOR_ASSETS[to.toUpperCase()]
  if (!fromAsset || !toAsset || !(amount > 0)) return null
  const base = Math.round(amount * 1e8)
  if (!(base > 0)) return null
  const body = await readJson(`${GATEWAY}/thorchain/quote/swap?from_asset=${fromAsset}&to_asset=${toAsset}&amount=${base}`)
  const row = record(body)
  const outBase = Number(row?.expected_amount_out)
  if (!Number.isFinite(outBase) || outBase <= 0) return null
  const fees = record(row?.fees)
  const slippage = Number(fees?.slippage_bps)
  const seconds = Number(row?.total_swap_seconds)
  return {
    amountOut: outBase / 1e8,
    slippageBps: Number.isFinite(slippage) && slippage >= 0 ? slippage : 0,
    etaSeconds: Number.isFinite(seconds) && seconds > 0 ? Math.max(seconds, 600) : 600
  }
}

export async function thorInbound(chain: string): Promise<string | null> {
  const body = await readJson(`${GATEWAY}/thorchain/inbound_addresses`)
  if (!Array.isArray(body)) return null
  const wanted = chain.toUpperCase() === 'RUNE' ? 'THOR' : chain.toUpperCase()
  const row = body.find(item => record(item)?.chain === wanted)
  const address = record(row)?.address
  return typeof address === 'string' && address ? address : null
}

export function thorMemo(asset: string, destination: string, minOut?: number): string {
  const thorAsset = THOR_ASSETS[asset.toUpperCase()]
  if (!thorAsset) return ''
  const limit = minOut && minOut > 0 ? Math.floor(minOut * 1e8) : 0
  return `=:${thorAsset}:${destination}:${limit}`
}
