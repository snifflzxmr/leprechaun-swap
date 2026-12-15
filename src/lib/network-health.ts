import { isDeniedAssetId, isDeniedChain } from './denied-assets.ts'

// Shapes the public THORNode and Midgard documents into the /status panel.
// The route caches the fetch; this function only reads the JSON it is given.

export type HealthChain = {
  chain: string
  trading: 'up' | 'paused'
  signing: 'up' | 'paused'
}

export type HealthPool = {
  asset: string
  depthUsd: number
  volume24h: number
}

export type NetworkHealth = {
  chains: HealthChain[]
  pools: HealthPool[]
  swapQueue: number
  outboundQueue: number
}

type Inbound = { chain?: string; halted?: boolean | string; chain_trading_paused?: boolean | string; global_trading_paused?: boolean | string }
type Pool = { asset?: string; runeDepth?: string; assetPriceUSD?: string; volume24h?: string; status?: string }

const paused = (value: boolean | string | undefined) => value === true || value === 'true'

const MAIN = ['BTC', 'ETH', 'LTC', 'BCH', 'DOGE', 'AVAX', 'BSC', 'BASE', 'GAIA', 'THOR', 'XRP', 'DASH', 'TRON']

export function buildNetworkHealth(input: {
  inbound: Inbound[]
  mimir: Record<string, number | undefined>
  pools: Pool[]
  runePriceUsd: number
  swapQueue: number
  outboundQueue: number
}): NetworkHealth {
  const chains = input.inbound
    .map(row => row.chain?.toUpperCase())
    .filter((chain): chain is string => !!chain && MAIN.includes(chain) && !isDeniedChain(chain))
    .filter((chain, index, list) => list.indexOf(chain) === index)
    .map(chain => {
      const row = input.inbound.find(item => item.chain?.toUpperCase() === chain)
      const tradingPaused =
        paused(row?.halted) ||
        paused(row?.chain_trading_paused) ||
        paused(row?.global_trading_paused) ||
        (input.mimir.HALTTRADING ?? 0) > 0 ||
        (input.mimir[`HALT${chain}TRADING`] ?? 0) > 0 ||
        (input.mimir[`HALT${chain}CHAIN`] ?? 0) > 0
      const signingPaused = (input.mimir.HALTSIGNING ?? 0) > 0 || (input.mimir[`HALTSIGNING${chain}`] ?? 0) > 0
      return {
        chain,
        trading: tradingPaused ? 'paused' : 'up',
        signing: signingPaused ? 'paused' : 'up'
      } satisfies HealthChain
    })

  const pools = input.pools
    .map(pool => {
      const rune = Number(pool.runeDepth) / 1e8
      const price = input.runePriceUsd
      const depthUsd = Number.isFinite(rune) && price > 0 ? rune * price * 2 : 0
      const volume = Number(pool.volume24h) / 1e8
      return {
        asset: pool.asset ?? '',
        depthUsd,
        volume24h: Number.isFinite(volume) ? volume * price : 0
      }
    })
    .filter(pool => pool.asset && pool.depthUsd > 0 && !isDeniedAssetId(pool.asset))
    .sort((a, b) => b.depthUsd - a.depthUsd)
    .slice(0, 8)

  return { chains, pools, swapQueue: input.swapQueue, outboundQueue: input.outboundQueue }
}
