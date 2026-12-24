import { Chain, EVMChains, WalletOption } from '@tcswap/core'
import { LEDGER_CHAINS, TREZOR_CHAINS } from '@/lib/hardware-wallets'

// Chain lists copied from the wallet packages so the picker can render before those
// packages load. A test compares them with the packages. Lists that spread EVMChains
// keep that array's duplicate Corn entry, because the packages do too.
//
// Binance's connector still lists Bitcoin for the Binance App's in-app browser. The
// Chrome extension has no Bitcoin provider, so the picker drops it.

const evm = [...EVMChains]

export const EVM_WALLET_CHAINS: Chain[] = evm

export const BRAVE_CHAINS: Chain[] = [...evm, Chain.Solana]

export const BINANCE_CONNECT_CHAINS: Chain[] = [
  Chain.Arbitrum,
  Chain.Avalanche,
  Chain.Base,
  Chain.BinanceSmartChain,
  Chain.Ethereum,
  Chain.Optimism,
  Chain.Polygon,
  Chain.Bitcoin,
  Chain.Solana,
  Chain.Tron
]

export const BINANCE_PICKER_CHAINS: Chain[] = BINANCE_CONNECT_CHAINS.filter(chain => chain !== Chain.Bitcoin)

export const EXODUS_CHAINS: Chain[] = [
  Chain.Arbitrum,
  Chain.Avalanche,
  Chain.Base,
  Chain.BinanceSmartChain,
  Chain.Ethereum,
  Chain.Optimism,
  Chain.Polygon,
  Chain.Bitcoin,
  Chain.Solana
]

export const KEPLR_CHAINS: Chain[] = [Chain.Cosmos, Chain.Kujira, Chain.Noble, Chain.THORChain, ...evm, Chain.Bitcoin]

export const OKX_CHAINS: Chain[] = [
  Chain.Arbitrum,
  Chain.Aurora,
  Chain.Avalanche,
  Chain.Base,
  Chain.Berachain,
  Chain.BinanceSmartChain,
  Chain.Bitcoin,
  Chain.Cosmos,
  Chain.Ethereum,
  Chain.Gnosis,
  Chain.Monad,
  Chain.Optimism,
  Chain.Polygon,
  Chain.XLayer,
  Chain.Tron
]

export const PHANTOM_CHAINS: Chain[] = [Chain.Bitcoin, Chain.Ethereum, Chain.Monad, Chain.Solana]

export const VULTISIG_CHAINS: Chain[] = [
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
  Chain.Kujira,
  Chain.Litecoin,
  Chain.Maya,
  Chain.Optimism,
  Chain.Polkadot,
  Chain.Polygon,
  Chain.Ripple,
  Chain.Solana,
  Chain.THORChain,
  Chain.Zcash,
  Chain.XLayer
]

export const KEYSTORE_CHAINS: Chain[] = [
  ...evm,
  Chain.Bitcoin,
  Chain.BitcoinCash,
  Chain.Dash,
  Chain.Dogecoin,
  Chain.Litecoin,
  Chain.Zcash,
  Chain.Cosmos,
  Chain.Kujira,
  Chain.Maya,
  Chain.Noble,
  Chain.THORChain,
  Chain.Polkadot,
  Chain.Chainflip,
  Chain.Cardano,
  Chain.Polkadot,
  Chain.Chainflip,
  Chain.Ripple,
  Chain.Solana,
  Chain.Sui,
  Chain.Ton,
  Chain.Tron,
  Chain.Near
]

export const TRON_CHAINS: Chain[] = [Chain.Tron]

export const WALLETCONNECT_CHAINS: Chain[] = [
  Chain.Arbitrum,
  Chain.Aurora,
  Chain.Avalanche,
  Chain.Base,
  Chain.Berachain,
  Chain.BinanceSmartChain,
  Chain.Cosmos,
  Chain.Ethereum,
  Chain.Kujira,
  Chain.Maya,
  Chain.Monad,
  Chain.Near,
  Chain.Optimism,
  Chain.Polygon,
  Chain.THORChain,
  Chain.Tron,
  Chain.XLayer
]

// THORWallet talks WalletConnect on these chains, and this site's WalletConnect
// connector can open them. Bitcoin, Litecoin and the other UTXO chains stay off:
// the connector has no bip122 namespace. Zcash stays excluded.
const THORWALLET_WALLETCONNECT = new Set<Chain>([
  Chain.Arbitrum,
  Chain.Avalanche,
  Chain.Base,
  Chain.BinanceSmartChain,
  Chain.Cosmos,
  Chain.Ethereum,
  Chain.Maya,
  Chain.Near,
  Chain.THORChain,
  Chain.Tron
])

export const THORWALLET_CHAINS: Chain[] = WALLETCONNECT_CHAINS.filter(chain => THORWALLET_WALLETCONNECT.has(chain))

export const walletConnectEnabled = () => !!process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID

export const supportedChains = {
  [WalletOption.BINANCE]: BINANCE_PICKER_CHAINS,
  [WalletOption.BRAVE]: BRAVE_CHAINS,
  [WalletOption.COINBASE_WEB]: EVM_WALLET_CHAINS,
  [WalletOption.EIP6963]: EVM_WALLET_CHAINS,
  [WalletOption.EXODUS]: EXODUS_CHAINS,
  [WalletOption.KEPLR]: KEPLR_CHAINS,
  [WalletOption.KEYSTORE]: KEYSTORE_CHAINS,
  [WalletOption.LEAP]: KEPLR_CHAINS,
  [WalletOption.LEDGER]: LEDGER_CHAINS,
  [WalletOption.LEDGER_LIVE]: LEDGER_CHAINS,
  [WalletOption.METAMASK]: EVM_WALLET_CHAINS,
  [WalletOption.RABBY]: EVM_WALLET_CHAINS,
  [WalletOption.OKX]: OKX_CHAINS,
  [WalletOption.OKX_MOBILE]: EVM_WALLET_CHAINS,
  [WalletOption.PHANTOM]: PHANTOM_CHAINS,
  [WalletOption.TREZOR]: TREZOR_CHAINS,
  [WalletOption.TRONLINK]: TRON_CHAINS,
  [WalletOption.TRUSTWALLET_WEB]: EVM_WALLET_CHAINS,
  [WalletOption.VULTISIG]: VULTISIG_CHAINS,
  [WalletOption.WALLETCONNECT]: WALLETCONNECT_CHAINS,
  [WalletOption.WALLET_SELECTOR]: [Chain.Near]
} satisfies Partial<Record<WalletOption, Chain[]>>
