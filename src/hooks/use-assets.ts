import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Chain, getChainConfig, isSecuredAssetIdentifier, ProviderName } from '@tcswap/helpers'
import { USwapApi } from '@tcswap/helpers/api'
import { Asset } from '@/components/swap/asset'
import { AppConfig } from '@/config'
import { useXmrSwapsEnabled } from '@/hooks/use-xmr-swaps'
import { ensureAggregatorClient } from '@/lib/aggregator'
import { getMayaMidgardPools, getMidgardPools } from '@/lib/api'
import { isDeniedAssetId, isDeniedChain } from '@/lib/denied-assets'
import { isXmrAssetId, isXmrChain, syntheticXmrAsset, THOR_BASE_DECIMALS, tokenIsXmr } from '@/lib/xmr'
import { tokenIsZano, ZANO_DECIMALS } from '@/lib/zano'
import { PRIVATE_PROVIDER } from '@/lib/private-provider'
import { useIsPrivateSwap } from '@/store/private-swap-store'

// Chains a private swap may start or end on. kyc.rip lists more, but an asset is only
// offered where this app can validate the address it pays out to and show the chain - so every
// entry has a validator in the SDK and an icon under public/networks.
// TON is omitted. kyc.rip's ton and gram listings, native and wrapped, have no no-KYC, no-log route.
export const PRIVATE_SWAP_CHAINS: Chain[] = [
  Chain.Arbitrum,
  Chain.Avalanche,
  Chain.Base,
  Chain.BinanceSmartChain,
  Chain.Bitcoin,
  Chain.BitcoinCash,
  Chain.Cardano,
  Chain.Cosmos,
  Chain.Dash,
  Chain.Dogecoin,
  Chain.Ethereum,
  Chain.Litecoin,
  Chain.Near,
  Chain.Optimism,
  Chain.Polygon,
  Chain.Ripple,
  Chain.Solana,
  Chain.Sui,
  Chain.THORChain,
  Chain.Tron
]

// The providers whose listing makes an asset selectable in the current tab: the native protocols
// on SWAP/LIMIT, the private catalogue alone on PRIVATE. An asset both list appears in both.
export const isAssetInMode = (asset: Asset, isPrivateSwap: boolean): boolean => {
  const providers = asset.providers ?? []
  return isPrivateSwap ? providers.includes(AppConfig.privateProvider) : providers.some(p => AppConfig.providers.includes(p))
}

type PrivateCatalogue = {
  assets?: Asset[]
  marks?: { chain: string; ticker: string }[]
}

export const useAssets = (): { assets?: Asset[]; isLoading: boolean; xmrEnabled: boolean; xmrListed: boolean } => {
  // Server answer. False until it arrives, so the public env var cannot list XMR.
  const xmrEnabled = useXmrSwapsEnabled()
  const { data, isLoading } = useQuery({
    queryKey: ['assets', xmrEnabled],
    queryFn: async () => {
      ensureAggregatorClient()
      const providers: ProviderName[] = [...AppConfig.providers]
      // Each list is its own product. A down aggregator must not hide the private catalogue, and a
      // down private catalogue must not hide THORChain and Maya.
      const [tokenLists, privateCatalogue] = await Promise.all([
        Promise.all(
          providers.map(provider =>
            USwapApi.getTokenList(provider).catch(() => {
              return { tokens: [] as Awaited<ReturnType<typeof USwapApi.getTokenList>>['tokens'] }
            })
          )
        ),
        fetch('/api/private/assets')
          .then(response => (response.ok ? (response.json() as Promise<PrivateCatalogue>) : { assets: [], marks: [] }))
          .catch(() => ({ assets: [], marks: [] }) as PrivateCatalogue)
      ])
      const listed = tokenLists.flatMap((l, i) =>
        l.tokens.map(token => ({
          token,
          provider: providers[i]
        }))
      )
      // The aggregator token list needs the site key. A local checkout without
      // that key still has to list RUNE, CACAO, and the pool assets so a routed
      // swap can be selected.
      const entries = listed.length > 0 ? listed : ((await poolFallbackEntries()) as typeof listed)

      const offerXmr = xmrEnabled

      const assets = new Map<string, Asset>()

      for (const { token, provider } of entries) {
        const xmr = tokenIsXmr(token)
        if (!token.chain) continue
        if (isDeniedChain(token.chain) || isDeniedAssetId(token.identifier)) continue
        // A listed XMR token is still hidden while the server says swaps are off.
        // Maya and the private provider are not a THORChain XMR pool.
        if (xmr && (!offerXmr || provider !== ProviderName.THORCHAIN)) continue
        // ZANO is private-catalogue only. A token-list row must not imply a THORChain pool.
        if (tokenIsZano(token)) continue
        if (!xmr && !getChainConfig(token.chain).chain) continue

        if (token.chain === Chain.Radix || token.chain === Chain.Kujira) {
          continue
        }

        const isSecured = isSecuredAssetIdentifier(token.identifier)
        const isTrade = !isSecured && token.identifier.includes('~')

        // The token list API returns TRON identifiers with the address segment uppercased
        // (e.g. TRON.USDT-TR7NHQJEKQ...), but Tron base58 addresses are case-sensitive and
        // tronWeb rejects them as invalid. Rebuild the identifier from the canonical address.
        const identifier = token.chain === Chain.Tron && token.address ? `${token.chain}.${token.ticker}-${token.address}` : token.identifier

        const key = `${token.chain}-${token.identifier}`.toLowerCase()
        const providers = assets.get(key)?.providers ?? []
        if (!providers.includes(provider)) providers.push(provider)

        const asset: Asset = {
          address: token.address,
          chain: token.chain,
          chainId: token.chainId,
          coingeckoId: token.coingeckoId,
          // THORChain quotes XMR in 1e8. A token list that reports Monero's 12 native decimals would disagree.
          decimals: xmr ? THOR_BASE_DECIMALS : token.decimals,
          identifier,
          isSecuredAsset: isSecured || undefined,
          isTradeAsset: isTrade || undefined,
          logoURI: xmr ? token.logoURI || '/networks/xmr.svg' : token.logoURI,
          name: token.name,
          providers,
          shortCode: token.shortCode,
          ticker: token.ticker
        }

        assets.set(key, asset)
      }

      const marks = new Set((privateCatalogue.marks ?? []).map(mark => `${mark.chain}:${mark.ticker}`.toLowerCase()))
      for (const asset of privateCatalogue.assets ?? []) {
        // XMR and ZANO are listed for the private tab even though they are not SDK chains.
        if (!asset.chain || (!tokenIsXmr(asset) && !tokenIsZano(asset) && !PRIVATE_SWAP_CHAINS.includes(asset.chain))) continue
        const key = `${asset.chain}-${asset.identifier}`.toLowerCase()
        const existing = assets.get(key)
        const providers = existing?.providers ?? []
        if (!providers.includes(PRIVATE_PROVIDER)) providers.push(PRIVATE_PROVIDER)
        const merged = { ...(existing ?? asset), providers, memo: asset.memo || existing?.memo }
        if (tokenIsXmr(asset) && !merged.logoURI) merged.logoURI = '/networks/xmr.svg'
        if (tokenIsZano(asset)) {
          merged.decimals = ZANO_DECIMALS
          // Always the local official badge. An upstream logo must not replace it.
          merged.logoURI = '/networks/zano.svg'
          merged.providers = providers.filter(provider => provider === PRIVATE_PROVIDER)
          if (!merged.providers.includes(PRIVATE_PROVIDER)) merged.providers.push(PRIVATE_PROVIDER)
        }
        assets.set(key, merged)
      }
      for (const asset of assets.values()) {
        if (tokenIsXmr(asset)) continue
        if (marks.has(`${asset.chain}:${asset.ticker}`.toLowerCase()) && !asset.providers.includes(PRIVATE_PROVIDER)) {
          asset.providers.push(PRIVATE_PROVIDER)
        }
      }

      // The aggregator Maya token list omits ADA even though ADA.ADA is live.
      // Merge available Maya native pools so Standard can quote ADA <-> CACAO.
      const mayaPools = await getMayaMidgardPools().catch(() => [])
      for (const pool of mayaPools) {
        const identifier = pool.asset
        if (!identifier || identifier.includes('-') || identifier.includes('~') || identifier.includes('/')) continue
        if (isDeniedAssetId(identifier)) continue
        const entry = poolToken(identifier, ProviderName.MAYACHAIN)
        if (!entry) continue
        const key = `${entry.token.chain}-${entry.token.identifier}`.toLowerCase()
        const existing = assets.get(key)
        const providers = existing?.providers ?? []
        if (!providers.includes(ProviderName.MAYACHAIN)) providers.push(ProviderName.MAYACHAIN)
        assets.set(key, {
          ...(existing ?? {
            chain: entry.token.chain as Asset['chain'],
            chainId: entry.token.chainId || entry.token.chain || 'ADA',
            decimals: entry.token.decimals,
            identifier: entry.token.identifier,
            ticker: entry.token.ticker,
            name: entry.token.name,
            logoURI: entry.token.chain === 'ADA' ? '/networks/ada.svg' : entry.token.logoURI
          }),
          providers,
          logoURI: existing?.logoURI || (entry.token.chain === 'ADA' ? '/networks/ada.svg' : entry.token.logoURI)
        })
      }

      const list = Array.from(assets.values())
      if (offerXmr) {
        const listed = list.find(asset => isXmrChain(asset.chain) || isXmrAssetId(asset.identifier))
        if (listed) {
          if (!listed.providers.includes(ProviderName.THORCHAIN)) listed.providers.push(ProviderName.THORCHAIN)
          // The native path quotes XMR in 1e8. A private-only listing can use Monero's 12.
          listed.decimals = THOR_BASE_DECIMALS
        } else {
          list.push(syntheticXmrAsset() as unknown as Asset)
        }
      }

      return { assets: list, xmrEnabled: offerXmr }
    },
    refetchOnMount: false,
    refetchOnWindowFocus: false
  })

  return {
    assets: data?.assets,
    isLoading,
    xmrListed: data?.xmrEnabled ?? false,
    xmrEnabled
  }
}

type TokenEntry = {
  token: {
    chain?: string
    chainId?: string
    identifier: string
    ticker: string
    decimals: number
    address?: string
    logoURI?: string
    name?: string
    shortCode?: string
  }
  provider: ProviderName
}

function poolToken(identifier: string, provider: ProviderName): TokenEntry | undefined {
  const chain = identifier.split(/[./-]/)[0]?.toUpperCase()
  if (!chain || isDeniedChain(chain) || isDeniedAssetId(identifier)) return undefined
  if (!(Object.values(Chain) as string[]).includes(chain)) return undefined
  const ticker = (identifier.split('.')[1] || chain).split('-')[0] || chain
  let decimals = 8
  try {
    decimals = getChainConfig(chain as Chain).baseDecimal
  } catch {
    decimals = 8
  }
  if (identifier.toUpperCase() === 'MAYA.CACAO') decimals = 10
  return {
    provider,
    token: {
      chain,
      chainId: chain,
      identifier,
      ticker,
      decimals,
      name: ticker
    }
  }
}

async function poolFallbackEntries(): Promise<TokenEntry[]> {
  const [thor, maya] = await Promise.all([getMidgardPools().catch(() => []), getMayaMidgardPools().catch(() => [])])
  const entries: TokenEntry[] = []
  const seen = new Set<string>()
  const add = (identifier: string, provider: ProviderName) => {
    const key = `${provider}:${identifier.toUpperCase()}`
    if (seen.has(key)) return
    const entry = poolToken(identifier, provider)
    if (!entry) return
    seen.add(key)
    entries.push(entry)
  }
  add('THOR.RUNE', ProviderName.THORCHAIN)
  add('MAYA.CACAO', ProviderName.MAYACHAIN)
  for (const pool of thor) if (pool.asset) add(pool.asset, ProviderName.THORCHAIN)
  for (const pool of maya) if (pool.asset) add(pool.asset, ProviderName.MAYACHAIN)
  return entries
}

// The assets selectable in the current tab (see isAssetInMode).
export const useModeAssets = (): { assets?: Asset[]; isLoading: boolean } => {
  const { assets, isLoading } = useAssets()
  const isPrivateSwap = useIsPrivateSwap()

  const modeAssets = useMemo(
    () => assets?.filter(asset => isAssetInMode(asset, isPrivateSwap) && !isDeniedChain(asset.chain) && !isDeniedAssetId(asset.identifier)),
    [assets, isPrivateSwap]
  )

  return { assets: modeAssets, isLoading }
}
