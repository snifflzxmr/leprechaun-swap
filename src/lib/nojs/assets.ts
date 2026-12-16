import { Chain, getChainConfig } from '@tcswap/core'
import { isDeniedAssetId, isDeniedChain } from '@/lib/denied-assets'
import { isXmrAssetId, isXmrChain } from '@/lib/xmr'
import { isZanoAssetId, isZanoChain } from '@/lib/zano'
import { upstreamFetch } from '@/lib/upstream'
import { canValidateChain } from '@/lib/nojs/address'

// Chains the swap UI itself refuses to list (see use-assets).
const SKIPPED = new Set<string>([Chain.Kujira, Chain.Radix])

const PREFERRED = ['BTC', 'ETH', 'THOR', 'LTC', 'BCH', 'DOGE', 'GAIA', 'AVAX', 'BSC', 'BASE', 'SOL', 'TRON', 'XRP', 'DASH', 'MAYA']

const THOR_POOLS = 'https://gateway.liquify.com/chain/thorchain_midgard/v2/pools'
const MAYA_POOLS = 'https://midgard.mayachain.info/v2/pools'

export type NojsAsset = {
  id: string
  chain: Chain
  ticker: string
  chainLabel: string
}

const FALLBACK: { id: string }[] = [
  { id: 'BTC.BTC' },
  { id: 'ETH.ETH' },
  { id: 'THOR.RUNE' },
  { id: 'LTC.LTC' },
  { id: 'BCH.BCH' },
  { id: 'DOGE.DOGE' },
  { id: 'GAIA.ATOM' },
  { id: 'AVAX.AVAX' },
  { id: 'BSC.BNB' },
  { id: 'SOL.SOL' },
  { id: 'TRON.TRX' },
  { id: 'XRP.XRP' },
  { id: 'MAYA.CACAO' }
]

let cache: { at: number; assets: NojsAsset[] } | undefined

export function chainOfAsset(id: string): Chain | null {
  const prefix = id.split('.')[0]?.toUpperCase() ?? ''
  if (!prefix || SKIPPED.has(prefix)) return null
  if (isXmrChain(prefix) || isXmrAssetId(id) || isZanoChain(prefix) || isZanoAssetId(id) || isDeniedChain(prefix) || isDeniedAssetId(id)) return null
  if (!(Object.values(Chain) as string[]).includes(prefix)) return null
  return prefix as Chain
}

export function tickerOf(id: string): string {
  const rest = id.split('.')[1] ?? id
  return (rest.split('-')[0] || rest).toUpperCase()
}

function chainLabel(chain: Chain): string {
  const named: Partial<Record<Chain, string>> = {
    [Chain.BinanceSmartChain]: 'BNB Smart Chain',
    [Chain.BitcoinCash]: 'Bitcoin Cash',
    [Chain.Ripple]: 'XRP Ledger',
    [Chain.Maya]: 'Maya Protocol',
    [Chain.THORChain]: 'THORChain'
  }
  if (named[chain]) return named[chain] as string
  try {
    const name = getChainConfig(chain).name || chain
    return name.replace(/([a-z])([A-Z])/g, '$1 $2')
  } catch {
    return chain
  }
}

export function toNojsAsset(id: string): NojsAsset | null {
  if (id.includes('~') || id.includes('/')) return null
  const chain = chainOfAsset(id)
  if (!chain || !canValidateChain(chain)) return null
  return { id, chain, ticker: tickerOf(id), chainLabel: chainLabel(chain) }
}

function fallbackAssets(): NojsAsset[] {
  return FALLBACK.map(item => toNojsAsset(item.id)).filter((item): item is NojsAsset => !!item)
}

async function readPools(url: string): Promise<string[]> {
  const response = await upstreamFetch(url, { signal: AbortSignal.timeout(12_000) }).catch(() => null)
  if (!response?.ok) return []
  const data = (await response.json().catch(() => null)) as { asset?: string; status?: string }[] | null
  if (!Array.isArray(data)) return []
  return data.filter(pool => pool.status?.toLowerCase() === 'available' && pool.asset).map(pool => pool.asset as string)
}

function sortAssets(assets: NojsAsset[]): NojsAsset[] {
  return [...assets].sort((a, b) => {
    const ai = PREFERRED.indexOf(a.chain)
    const bi = PREFERRED.indexOf(b.chain)
    const ao = ai === -1 ? PREFERRED.length : ai
    const bo = bi === -1 ? PREFERRED.length : bi
    if (ao !== bo) return ao - bo
    return a.ticker.localeCompare(b.ticker) || a.id.localeCompare(b.id)
  })
}

export async function listNojsAssets(): Promise<NojsAsset[]> {
  if (cache && Date.now() - cache.at < 60_000) return cache.assets

  const [thor, maya] = await Promise.all([readPools(THOR_POOLS), readPools(MAYA_POOLS)])
  const ids = new Map<string, NojsAsset>()
  for (const asset of fallbackAssets()) ids.set(asset.id.toUpperCase(), asset)
  for (const id of [...thor, ...maya]) {
    const asset = toNojsAsset(id)
    if (!asset) continue
    ids.set(asset.id.toUpperCase(), asset)
  }

  const assets = sortAssets([...ids.values()])
  cache = { at: Date.now(), assets }
  return assets
}

export function findNojsAsset(assets: NojsAsset[], id: string): NojsAsset | undefined {
  const trimmed = id.trim()
  return assets.find(asset => asset.id === trimmed) ?? assets.find(asset => asset.id.toUpperCase() === trimmed.toUpperCase())
}
