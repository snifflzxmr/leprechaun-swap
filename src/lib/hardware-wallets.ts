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

type TrezorInitSettings = {
  popup?: boolean
  coreMode?: 'auto' | 'popup' | 'iframe' | 'suite-desktop'
  lazyLoad?: boolean
  manifest?: { email?: string; appUrl?: string; appName?: string }
}

// @trezor/connect-web serves its UI from https://connect.trezor.io. Popup mode
// (coreMode: 'popup') runs the core in that window, which is what talks to the
// device. The page only opens the window.
export function trezorPopupSettings<T extends TrezorInitSettings>(settings: T): T & { popup: true; coreMode: 'popup' } {
  return { ...settings, popup: true, coreMode: 'popup' }
}

type TrezorConnectApi = {
  init: (settings?: TrezorInitSettings) => unknown
  __leprechaunPopup?: boolean
}

// The wallet package calls init without a core mode. Pin the shared module to
// the hosted popup before that call, so a later init keeps these settings.
async function pinTrezorPopup() {
  const mod = (await import('@trezor/connect-web')) as { default: TrezorConnectApi }
  const connect = mod.default
  if (connect.__leprechaunPopup) return
  const init = connect.init.bind(connect)
  connect.init = (settings?: TrezorInitSettings) => init(trezorPopupSettings(settings ?? {}))
  connect.__leprechaunPopup = true
}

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
    await pinTrezorPopup()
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
