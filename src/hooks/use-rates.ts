import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { USwapNumber } from '@tcswap/core'
import { ProviderName } from '@tcswap/helpers'
import { useQuote } from '@/hooks/use-quote'
import { useAssetFrom, useAssetTo } from '@/hooks/use-swap'
import { getDexScreenerTokens, getMayaMidgardCacaoPrice, getMayaMidgardPools, getMidgardPools, getMidgardRunePrice } from '@/lib/api'
import { getThorPools } from '@/lib/thorchain-api'
import { isXmrAssetId } from '@/lib/xmr'

export type AssetRateMap = Record<string, USwapNumber>
export type AssetLogoMap = Record<string, string>

const RUNE_IDENTIFIER = 'THOR.RUNE'
const CACAO_IDENTIFIER = 'MAYA.CACAO'
const WRAPPED_NEAR = 'wrap.near'

const isMayaProvider = (provider?: ProviderName) => provider === ProviderName.MAYACHAIN || provider === ProviderName.MAYACHAIN_STREAMING

const TOR_UNIT = 1e8

// THORChain USD prices come from THORNode, in TOR - the chain's own USD unit of account, the median of its
// stablecoin pools. Midgard's `assetPriceUSD` is rebuilt from the pool depths it tracks event by event, and
// those drift from the real balances: ETH.USDT and BSC.USDT read $0.83 and $0.57 while the chain swapped them
// at $1 (issue #220). Midgard is only the fallback for a THORNode outage.
const getThorPrices = async (): Promise<[{ asset: string; price: number }[], number]> => {
  try {
    const pools = await getThorPools()
    // RUNE is priced off the deepest pool: a pool's TOR price is RUNE's TOR price times its RUNE/asset ratio.
    const deepest = pools.reduce((a, b) => (parseFloat(b.balance_rune) > parseFloat(a.balance_rune) ? b : a))
    const runePrice = ((parseFloat(deepest.asset_tor_price) / TOR_UNIT) * parseFloat(deepest.balance_asset)) / parseFloat(deepest.balance_rune)
    // With no stablecoin pool to anchor TOR the node answers 200 with every price at zero
    if (!(runePrice > 0)) throw new Error('THORNode has no TOR prices')
    return [pools.map(pool => ({ asset: pool.asset, price: parseFloat(pool.asset_tor_price) / TOR_UNIT })), runePrice]
  } catch (error) {
    console.warn('THORNode prices unavailable, falling back to Midgard', error)
    const [pools, runePrice] = await Promise.all([getMidgardPools(), getMidgardRunePrice()])
    return [pools.map(pool => ({ asset: pool.asset, price: parseFloat(pool.assetPriceUSD) })), runePrice]
  }
}

export const useRates = (identifiers: string[], provider?: ProviderName): { rates: AssetRateMap; logos: AssetLogoMap; isLoading: boolean } => {
  const { data: poolData, isLoading: poolLoading } = useQuery({
    queryKey: ['thorchain-pool-prices'],
    queryFn: async () => {
      const [[pools, runePrice], mayaPools, cacaoPrice] = await Promise.all([
        getThorPrices(),
        getMayaMidgardPools().catch(() => []),
        getMayaMidgardCacaoPrice().catch(() => NaN)
      ])

      const thor: AssetRateMap = {}
      const maya: AssetRateMap = {}

      for (const pool of mayaPools) {
        const price = parseFloat(pool.assetPriceUSD)
        if (pool.asset && !isNaN(price) && price > 0) {
          maya[pool.asset.toLowerCase()] = new USwapNumber(price)
        }
      }

      for (const pool of pools) {
        const price = pool.price
        if (pool.asset && !isNaN(price) && price > 0) {
          thor[pool.asset.toLowerCase()] = new USwapNumber(price)

          // Mirror the L1 pool price onto the corresponding Secured Asset identifier
          // (e.g. BTC.BTC -> BTC-BTC, ETH.USDC-0x… -> ETH-USDC-0x…). Secured assets track
          // 1:1 with the underlying L1 asset, so the L1 pool price is a close proxy.
          const dotIndex = pool.asset.indexOf('.')
          if (dotIndex > 0) {
            const chainPart = pool.asset.slice(0, dotIndex)
            const tickerPart = pool.asset.slice(dotIndex + 1)
            const securedKey = `${chainPart}-${tickerPart}`.toLowerCase()
            thor[securedKey] = new USwapNumber(price)
          }
        }
      }

      if (!isNaN(runePrice) && runePrice > 0) {
        thor[RUNE_IDENTIFIER.toLowerCase()] = new USwapNumber(runePrice)
      }

      if (!isNaN(cacaoPrice) && cacaoPrice > 0) {
        maya[CACAO_IDENTIFIER.toLowerCase()] = new USwapNumber(cacaoPrice)
      }

      return { thor, maya }
    },
    staleTime: 3 * 60_000,
    // Keeps a long-open tab priced at the market, and replaces Midgard fallback prices once THORNode is back
    refetchInterval: 3 * 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    // One failed fetch would otherwise blank all pricing for the session
    retry: 2
  })

  // Collect Solana mint addresses for tokens not covered by THORChain/Maya pools
  const solanaMints = useMemo(() => {
    const mints: string[] = []
    for (const id of identifiers) {
      if (id.toUpperCase().startsWith('SOL.') && id.includes('-')) {
        const mint = id.split('-').pop()
        if (mint) mints.push(mint)
      }
    }
    return mints
  }, [identifiers])

  // Collect Ethereum token addresses
  const ethAddresses = useMemo(() => {
    const addresses: string[] = []
    for (const id of identifiers) {
      if (id.toUpperCase().startsWith('ETH.') && id.includes('-')) {
        const addr = id.split('-').pop()
        if (addr) addresses.push(addr.toLowerCase())
      }
    }
    return addresses
  }, [identifiers])

  // NEAR has no THORChain/Maya pool. Its tokens are `NEAR.<TICKER>-<contract>`, and a contract can itself contain
  // '-' (`abg-966.meme-cooking.near`), so it is everything after the first '-'. The native coin trades as wNEAR.
  const nearContracts = useMemo(() => {
    const contracts = new Map<string, string>()
    for (const id of identifiers) {
      const upper = id.toUpperCase()
      const dash = id.indexOf('-')
      if (upper === 'NEAR.NEAR') contracts.set(id, WRAPPED_NEAR)
      else if (upper.startsWith('NEAR.') && dash > 0) contracts.set(id, id.slice(dash + 1).toLowerCase())
    }
    return contracts
  }, [identifiers])
  const nearAddresses = useMemo(() => Array.from(new Set(nearContracts.values())).sort(), [nearContracts])

  const { data: dexScreenerData, isLoading: dexScreenerLoading } = useQuery({
    queryKey: ['dexscreener-tokens-sol', solanaMints.slice().sort().join(',')],
    queryFn: () => getDexScreenerTokens(solanaMints, 'solana'),
    enabled: solanaMints.length > 0,
    staleTime: 3 * 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: false
  })

  const { data: dexScreenerEthData, isLoading: dexScreenerEthLoading } = useQuery({
    queryKey: ['dexscreener-tokens-eth', ethAddresses.slice().sort().join(',')],
    queryFn: () => getDexScreenerTokens(ethAddresses, 'ethereum'),
    enabled: ethAddresses.length > 0,
    staleTime: 3 * 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: false
  })

  const wantsXmr = identifiers.some(id => isXmrAssetId(id))
  const { data: xmrUsd } = useQuery({
    queryKey: ['xmr-usd'],
    queryFn: async () => {
      const response = await fetch('/api/xmr-price')
      if (!response.ok) return null
      const body = (await response.json()) as { usd?: unknown }
      return typeof body.usd === 'number' && body.usd > 0 ? body.usd : null
    },
    enabled: wantsXmr,
    staleTime: 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: false
  })

  const { data: dexScreenerNearData, isLoading: dexScreenerNearLoading } = useQuery({
    queryKey: ['dexscreener-tokens-near', nearAddresses.join(',')],
    queryFn: () => getDexScreenerTokens(nearAddresses, 'near'),
    enabled: nearAddresses.length > 0,
    staleTime: 3 * 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retry: false
  })

  const rates: AssetRateMap = {}
  const logos: AssetLogoMap = {}
  if (poolData) {
    // Price from the route's own network first
    const preferMaya = isMayaProvider(provider)
    const primary = preferMaya ? poolData.maya : poolData.thor
    const secondary = preferMaya ? poolData.thor : poolData.maya
    for (const id of identifiers) {
      const key = id.toLowerCase()
      const price = primary[key] ?? secondary[key]
      if (price) rates[id] = price
    }
  }

  // Supplement with DexScreener prices and logos for Solana tokens
  if (dexScreenerData) {
    for (const id of identifiers) {
      if (id.toUpperCase().startsWith('SOL.') && id.includes('-')) {
        const mint = id.split('-').pop()!
        const info = dexScreenerData[mint]
        if (info?.price && !rates[id]) rates[id] = new USwapNumber(info.price)
        if (info?.logo) logos[id] = info.logo
      }
    }
  }

  if (dexScreenerEthData) {
    for (const id of identifiers) {
      if (id.toUpperCase().startsWith('ETH.') && id.includes('-')) {
        const addr = id.split('-').pop()!.toLowerCase()
        const info = dexScreenerEthData[addr]
        if (info?.price && !rates[id]) rates[id] = new USwapNumber(info.price)
        if (info?.logo) logos[id] = info.logo
      }
    }
  }

  if (wantsXmr && xmrUsd) {
    for (const id of identifiers) {
      if (isXmrAssetId(id) && !rates[id]) rates[id] = new USwapNumber(xmrUsd)
    }
  }

  if (dexScreenerNearData) {
    nearContracts.forEach((contract, id) => {
      const info = dexScreenerNearData[contract]
      if (info?.price && !rates[id]) rates[id] = new USwapNumber(info.price)
      if (info?.logo) logos[id] = info.logo
    })
  }

  const dexScreenerPending = solanaMints.length > 0 && dexScreenerLoading
  const dexScreenerEthPending = ethAddresses.length > 0 && dexScreenerEthLoading
  const dexScreenerNearPending = nearAddresses.length > 0 && dexScreenerNearLoading

  return {
    rates,
    logos,
    isLoading: poolLoading || dexScreenerPending || dexScreenerEthPending || dexScreenerNearPending || identifiers.length === 0
  }
}

export const useSwapRates = () => {
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const identifiers = [assetFrom?.identifier, assetTo?.identifier].filter(Boolean).sort() as string[]
  const { pricingQuote: quote } = useQuote()
  const { rates } = useRates(identifiers, quote?.providers[0])

  return {
    rateFrom: assetFrom && rates[assetFrom.identifier],
    rateTo: assetTo && rates[assetTo.identifier]
  }
}

// History prefers a rate saved with the order when the pool price is missing.
export const preferRate = (isPrivate: boolean, poolRate?: USwapNumber, savedRate?: USwapNumber) =>
  isPrivate ? (savedRate ?? poolRate) : (poolRate ?? savedRate)
