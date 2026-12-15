import { isDeniedChain } from './denied-assets.ts'

// Which chains are trading, from THORChain and Maya mimir plus each network's inbound_addresses.
// A chain is unusable for the default pair only when every network that lists it has paused it.
// A chain the user then picks stays selected; the halt banner names the network.

export type ChainFlag = 'up' | 'paused' | 'absent'

export type ChainLive = {
  chain: string
  thor: ChainFlag
  maya: ChainFlag
}

export type InboundRow = { chain?: string; halted?: boolean | string }

export type HaltSources = {
  thorMimir: Record<string, number | undefined>
  mayaMimir: Record<string, number | undefined>
  thorInbound: InboundRow[]
  mayaInbound: InboundRow[]
}

const PREFERRED = ['BTC', 'ETH', 'LTC', 'BCH', 'DOGE', 'GAIA', 'AVAX', 'BSC', 'THOR', 'MAYA']

const SELL_IDS = ['BTC.BTC', 'LTC.LTC', 'BCH.BCH', 'THOR.RUNE', 'DOGE.DOGE', 'ETH.ETH']
const BUY_IDS = ['ETH.ETH', 'LTC.LTC', 'BCH.BCH', 'DOGE.DOGE', 'THOR.RUNE', 'GAIA.ATOM', 'AVAX.AVAX', 'BSC.BNB']

const haltedFlag = (value: boolean | string | undefined) => value === true || value === 'true'

const mimirPaused = (mimir: Record<string, number | undefined>, chain: string) =>
  (mimir.HALTTRADING ?? 0) > 0 || (mimir[`HALT${chain}TRADING`] ?? 0) > 0 || (mimir[`HALT${chain}CHAIN`] ?? 0) > 0

function chainsNamed(inbound: InboundRow[]): Set<string> {
  const names = new Set<string>()
  // Only chains the network lists on inbound addresses. Mimir also carries typos
  // (HALTTRRONTRADING) that are not chains a swap can use.
  for (const row of inbound) {
    if (row.chain) names.add(row.chain.toUpperCase())
  }
  return names
}

function flagFor(chain: string, mimir: Record<string, number | undefined>, inbound: InboundRow[]): ChainFlag {
  const row = inbound.find(item => item.chain?.toUpperCase() === chain)
  const known = row !== undefined || mimirPaused(mimir, chain)
  if (!known) return 'absent'
  if (mimirPaused(mimir, chain) || haltedFlag(row?.halted)) return 'paused'
  return 'up'
}

export function buildChainStatus(sources: HaltSources): ChainLive[] {
  const names = chainsNamed([...sources.thorInbound, ...sources.mayaInbound])
  const rows = [...names]
    .filter(chain => !isDeniedChain(chain))
    .map(chain => ({
      chain,
      thor: flagFor(chain, sources.thorMimir, sources.thorInbound),
      maya: flagFor(chain, sources.mayaMimir, sources.mayaInbound)
    }))
  return rows.sort((a, b) => {
    const ai = PREFERRED.indexOf(a.chain)
    const bi = PREFERRED.indexOf(b.chain)
    if (ai === -1 && bi === -1) return a.chain.localeCompare(b.chain)
    if (ai === -1) return 1
    if (bi === -1) return -1
    return ai - bi
  })
}

export function unusableChains(rows: ChainLive[]): Set<string> {
  const unusable = new Set<string>()
  for (const row of rows) {
    const listed = [row.thor, row.maya].filter(flag => flag !== 'absent')
    if (listed.length > 0 && listed.every(flag => flag === 'paused')) unusable.add(row.chain)
  }
  return unusable
}

export function pausedNetworks(row: ChainLive): Array<'thor' | 'maya'> {
  const networks: Array<'thor' | 'maya'> = []
  if (row.thor === 'paused') networks.push('thor')
  if (row.maya === 'paused') networks.push('maya')
  return networks
}

export function chainOfIdentifier(id: string): string {
  const head = id.split('.')[0] ?? id
  const base = head.split('~')[0] ?? head
  return (base.split('-')[0] ?? base).toUpperCase()
}

export function pickDefaultPair<T extends { identifier: string; chain: string }>(assets: T[], unusable: Set<string>) {
  const live = (asset: T) => !unusable.has(asset.chain.toUpperCase()) && !unusable.has(chainOfIdentifier(asset.identifier))
  const byId = (id: string) => assets.find(asset => asset.identifier === id && live(asset))
  const sell = SELL_IDS.map(byId).find((asset): asset is T => !!asset) ?? assets.find(live)
  const buy =
    BUY_IDS.map(byId).find(asset => !!asset && asset.identifier !== sell?.identifier) ??
    assets.find(asset => live(asset) && asset.identifier !== sell?.identifier)
  return { sell, buy }
}
