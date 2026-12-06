import { Chain } from '@tcswap/core'

// Chain lists copied from @tcswap/wallet-hardware so the picker can render before that package loads.
// The package itself (and Ledger's WebHID / Trezor Connect) is imported only when the user connects.

export const LEDGER_CHAINS: Chain[] = [
  Chain.Arbitrum,
  Chain.Aurora,
  Chain.Avalanche,
  Chain.Base,
  Chain.BinanceSmartChain,
  Chain.Bitcoin,
  Chain.BitcoinCash,
  Chain.Cosmos,
  Chain.Dash,
  Chain.Dogecoin,
  Chain.Ethereum,
  Chain.Gnosis,
  Chain.Litecoin,
  Chain.Monad,
  Chain.Near,
  Chain.Optimism,
  Chain.Polygon,
  Chain.Ripple,
  Chain.THORChain,
  Chain.XLayer,
  Chain.Tron,
  Chain.Zcash
]

export const TREZOR_CHAINS: Chain[] = [
  Chain.Arbitrum,
  Chain.Aurora,
  Chain.Avalanche,
  Chain.Base,
  Chain.BinanceSmartChain,
  Chain.Bitcoin,
  Chain.BitcoinCash,
  Chain.Dash,
  Chain.Dogecoin,
  Chain.Ethereum,
  Chain.Gnosis,
  Chain.Litecoin,
  Chain.Monad,
  Chain.Optimism,
  Chain.Polygon,
  Chain.XLayer,
  Chain.Zcash
]

type AddChain = (wallet: unknown) => unknown
type ConnectOptions = { addChain: AddChain; supportedChains?: Chain[]; walletType?: string }
type ConnectFn = (chains: Chain[], derivationPath?: number[]) => Promise<boolean>

// Registers a connect function that pulls the hardware package on the first connect call.
export function lazyHardwareWallet(kind: 'ledger' | 'trezor', supportedChains: Chain[]) {
  const name = kind === 'ledger' ? 'connectLedger' : 'connectTrezor'
  let options: ConnectOptions | undefined

  const connect: ConnectFn = async (chains, derivationPath) => {
    if (!options) return false
    if (kind === 'ledger') {
      const { ledgerWallet } = await import('@tcswap/wallets/ledger')
      return ledgerWallet.connectLedger.connectWallet(options)(chains, derivationPath as never)
    }
    const { trezorWallet } = await import('@tcswap/wallets/trezor')
    return trezorWallet.connectTrezor.connectWallet(options)(chains, derivationPath as never)
  }

  return {
    [name]: {
      connectWallet: (given: ConnectOptions) => {
        options = given
        return connect
      },
      supportedChains
    }
  }
}
