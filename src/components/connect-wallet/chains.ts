import { Chain } from '@tcswap/core'
import { getChainConfig } from '@tcswap/helpers'

export const ALL_CHAINS = [
  Chain.Arbitrum,
  Chain.Avalanche,
  Chain.Base,
  Chain.BinanceSmartChain,
  Chain.Bitcoin,
  Chain.BitcoinCash,
  Chain.Cosmos,
  Chain.Dash,
  Chain.Dogecoin,
  Chain.Ethereum,
  Chain.Litecoin,
  Chain.Maya,
  Chain.Ripple,
  Chain.Solana,
  Chain.THORChain,
  Chain.Tron,
  Chain.Zcash
]

export const COMING_SOON_CHAINS = ['TAO']

export const chainLabel = (c: Chain | string): string => {
  switch (c) {
    case Chain.BinanceSmartChain:
      return 'BNB Smart Chain'
    case Chain.BitcoinCash:
      return 'Bitcoin Cash'
    case Chain.Tron:
      return 'TRON'
    case Chain.Ripple:
      return 'XRP Ledger'
    case Chain.Maya:
      return 'Maya Protocol'
    case 'XMR':
      return 'Monero'
    case 'ZANO':
      return 'Zano'
    case 'TAO':
      return 'Bittensor'
    default:
      // getChainConfig returns {} for chains the SDK doesn't know, so the raw id is the fallback.
      return getChainConfig(c as Chain).name ?? c
  }
}
