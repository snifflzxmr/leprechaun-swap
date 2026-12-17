import { getEIP6963Provider, getMetaMaskProvider, okxMobileEnabled, RABBY_RDNS, WalletOption } from '@tcswap/core'
// Type-only: brings in the wallet SDK's Window providers (ethereum, phantom, …).
import type {} from '@tcswap/wallet-extensions'
import { getBinanceBitcoinProvider, getBinanceEVMProvider } from '@tcswap/wallets/binance'
import { getBraveEVMProvider, getBraveSolanaProvider } from '@tcswap/wallets/brave'
import { walletConnectEnabled } from '@/lib/wallet-chains'

// Imported only by the connect dialog, which itself loads when the user opens it.
export const isWalletAvailable = (option: WalletOption) => {
  // prettier-ignore
  switch (option) {
    case WalletOption.METAMASK: return getMetaMaskProvider()
    case WalletOption.VULTISIG: return window?.vultisig
    case WalletOption.PHANTOM: return window?.phantom
    case WalletOption.KEPLR: return window?.keplr
    case WalletOption.OKX: return window?.okxwallet
    // Some Binance builds publish only the shared `window.unisat`/`window.ethereum` slots, flagged `isBinance`.
    case WalletOption.BINANCE: return window?.binancew3w || getBinanceEVMProvider() || getBinanceBitcoinProvider()
    case WalletOption.TRONLINK: return window?.tronLink || window?.tronWeb
    case WalletOption.EXODUS: return window?.exodus || window?.ethereum?.isExodus
    // Rabby's own announcement, since `window.ethereum` is MetaMask's unless Rabby is the default wallet.
    case WalletOption.RABBY: return getEIP6963Provider(RABBY_RDNS) || window?.ethereum?.isRabby
    case WalletOption.LEDGER:
    case WalletOption.TREZOR:
    case WalletOption.KEYSTORE: return true
    case WalletOption.WALLETCONNECT: return walletConnectEnabled()

    case WalletOption.BRAVE:
      return getBraveSolanaProvider() || getBraveEVMProvider()
    case WalletOption.TRUSTWALLET_WEB:
      return window?.ethereum?.isTrust || window?.trustwallet
    case WalletOption.COINBASE_WEB:
      return ((window?.ethereum?.overrideIsMetaMask && window?.ethereum?.selectedProvider?.isCoinbaseWallet) || window?.coinbaseWalletExtension)
    case WalletOption.OKX_MOBILE:
      return okxMobileEnabled()
    case WalletOption.BITGET:
      return window?.bitkeep?.ethereum
    case WalletOption.ONEKEY:
      return window?.$onekey?.ethereum

    default:
      return false
  }
}
