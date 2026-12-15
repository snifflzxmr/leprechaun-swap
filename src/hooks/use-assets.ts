import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Chain, getChainConfig, isSecuredAssetIdentifier, ProviderName } from '@tcswap/helpers'
import { USwapApi } from '@tcswap/helpers/api'
import { Asset } from '@/components/swap/asset'
import { AppConfig } from '@/config'
import { useXmrSwapsEnabled } from '@/hooks/use-xmr-swaps'
import { isDeniedAssetId, isDeniedChain } from '@/lib/denied-assets'
import { isXmrAssetId, isXmrChain, syntheticXmrAsset, THOR_BASE_DECIMALS, tokenIsXmr } from '@/lib/xmr'
import { useIsPrivateSwap } from '@/store/private-swap-store'

// Chains a private (Houdini) swap may start or end on. Houdini lists more, but an asset is only
// offered where this app can validate the address it pays out to and show the chain - so every
// entry has a validator in the SDK and an icon under public/networks.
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
  Chain.Ton,
  Chain.Tron
]

// The providers whose listing makes an asset selectable in the current tab: the native protocols
// on SWAP/LIMIT, Houdini alone on PRIVATE. An asset both list appears in both.
export const isAssetInMode = (asset: Asset, isPrivateSwap: boolean): boolean => {
  const providers = asset.providers ?? []
  return isPrivateSwap ? providers.includes(AppConfig.privateProvider) : providers.some(p => AppConfig.providers.includes(p))
}

export const useAssets = (): { assets?: Asset[]; isLoading: boolean; xmrEnabled: boolean; xmrListed: boolean } => {
  // Server answer. False until it arrives, so the public env var cannot list XMR.
  const xmrEnabled = useXmrSwapsEnabled()
  const { data, isLoading } = useQuery({
    queryKey: ['assets', xmrEnabled],
    queryFn: async () => {
      const providers: ProviderName[] = [...AppConfig.providers, AppConfig.privateProvider]
      // The private provider's list is a separate product: if it is down or not yet synced the
      // SWAP tab must not go with it.
      const lists = await Promise.all(
        providers.map(provider =>
          USwapApi.getTokenList(provider).catch(error => {
            if (provider !== AppConfig.privateProvider) throw error
            console.warn(`Token list for ${provider} unavailable`, error)
            return { tokens: [] }
          })
        )
      )
      const entries = lists.flatMap((l, i) =>
        l.tokens.map(token => ({
          token,
          provider: providers[i]
        }))
      )

      const offerXmr = xmrEnabled

      const assets = new Map<string, Asset>()

      for (const { token, provider } of entries) {
        const xmr = tokenIsXmr(token)
        if (!token.chain) continue
        if (isDeniedChain(token.chain) || isDeniedAssetId(token.identifier)) continue
        // A listed XMR token is still hidden while the server says swaps are off.
        // Maya and the private provider are not a THORChain XMR pool.
        if (xmr && (!offerXmr || provider !== ProviderName.THORCHAIN)) continue
        if (!xmr && !getChainConfig(token.chain).chain) continue

        if (token.chain === Chain.Radix || token.chain === Chain.Kujira) {
          continue
        }

        if (provider === AppConfig.privateProvider && !xmr && !PRIVATE_SWAP_CHAINS.includes(token.chain)) {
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

      const list = Array.from(assets.values())
      if (offerXmr && !list.some(asset => isXmrChain(asset.chain) || isXmrAssetId(asset.identifier))) {
        list.push(syntheticXmrAsset() as unknown as Asset)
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
