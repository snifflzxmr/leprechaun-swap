import { Chain, WalletOption } from '@tcswap/core'
import { supportedChains, THORWALLET_CHAINS, walletConnectEnabled } from '@/lib/wallet-chains'
import { walletConnectChoice } from '@/lib/walletconnect-choice'

export enum WalletType {
  browser,
  hardware,
  mobile
}

export type WalletParams = {
  key: string
  type: WalletType
  label: string
  option: WalletOption
  link: string
  supportedChains: Chain[]
  // Shown, but not selectable. WalletConnect uses this when no project id is set.
  disabled?: boolean
}

export const WALLETS: WalletParams[] = [
  {
    key: 'metamask',
    label: 'MetaMask',
    type: WalletType.browser,
    option: WalletOption.METAMASK,
    link: 'https://metamask.io',
    supportedChains: supportedChains[WalletOption.METAMASK]
  },
  {
    key: 'vultisig',
    type: WalletType.browser,
    label: 'Vultisig',
    option: WalletOption.VULTISIG,
    link: 'https://vultisig.com',
    supportedChains: supportedChains[WalletOption.VULTISIG]
  },
  {
    key: 'phantom',
    type: WalletType.browser,
    label: 'Phantom',
    option: WalletOption.PHANTOM,
    link: 'https://phantom.app',
    supportedChains: supportedChains[WalletOption.PHANTOM]
  },
  {
    key: 'trustwallet',
    type: WalletType.browser,
    label: 'Trust Wallet',
    option: WalletOption.TRUSTWALLET_WEB,
    link: 'https://trustwallet.com',
    supportedChains: supportedChains[WalletOption.TRUSTWALLET_WEB]
  },
  {
    key: 'brave',
    type: WalletType.browser,
    label: 'Brave Wallet',
    option: WalletOption.BRAVE,
    link: 'https://brave.com/wallet',
    supportedChains: supportedChains[WalletOption.BRAVE]
  },
  {
    key: 'binance',
    type: WalletType.browser,
    label: 'Binance Wallet',
    option: WalletOption.BINANCE,
    link: 'https://www.binance.com/en/web3wallet',
    supportedChains: supportedChains[WalletOption.BINANCE]
  },
  {
    key: 'rabby',
    type: WalletType.browser,
    label: 'Rabby Wallet',
    option: WalletOption.RABBY,
    link: 'https://rabby.io',
    supportedChains: supportedChains[WalletOption.RABBY]
  },
  {
    key: 'exodus',
    type: WalletType.browser,
    label: 'Exodus',
    option: WalletOption.EXODUS,
    link: 'https://www.exodus.com/browser-extension',
    supportedChains: supportedChains[WalletOption.EXODUS]
  },
  {
    key: 'keplr',
    type: WalletType.browser,
    label: 'Keplr',
    option: WalletOption.KEPLR,
    link: 'https://www.keplr.app',
    supportedChains: supportedChains[WalletOption.KEPLR]
  },
  {
    key: 'okx',
    type: WalletType.browser,
    label: 'OKX',
    option: WalletOption.OKX,
    link: 'https://web3.okx.com',
    supportedChains: supportedChains[WalletOption.OKX]
  },
  {
    key: 'tronlink',
    type: WalletType.browser,
    label: 'TronLink',
    option: WalletOption.TRONLINK,
    link: 'https://www.tronlink.org',
    supportedChains: supportedChains[WalletOption.TRONLINK]
  },
  {
    key: 'walletconnect',
    type: WalletType.mobile,
    label: 'WalletConnect',
    option: WalletOption.WALLETCONNECT,
    link: 'https://walletconnect.network',
    supportedChains: supportedChains[WalletOption.WALLETCONNECT],
    disabled: !walletConnectEnabled()
  },
  {
    // Same WalletConnect session as the generic entry, listed so THORWallet is easy to pick.
    key: 'thorwallet',
    type: WalletType.mobile,
    label: 'THORWallet',
    option: WalletOption.WALLETCONNECT,
    link: 'https://www.thorwallet.org',
    supportedChains: THORWALLET_CHAINS,
    disabled: !walletConnectEnabled()
  },
  {
    key: 'ledger',
    type: WalletType.hardware,
    label: 'Ledger',
    option: WalletOption.LEDGER,
    link: 'https://www.ledger.com',
    supportedChains: supportedChains[WalletOption.LEDGER]
  },
  {
    key: 'trezor',
    type: WalletType.hardware,
    label: 'Trezor',
    option: WalletOption.TREZOR,
    link: 'https://trezor.io',
    supportedChains: supportedChains[WalletOption.TREZOR]
  },
  {
    key: 'keystore',
    type: WalletType.hardware,
    label: 'Keystore',
    option: WalletOption.KEYSTORE,
    link: 'https://www.keystore.com',
    supportedChains: supportedChains[WalletOption.KEYSTORE]
  }
]

export const wallet = (option: WalletOption) => {
  return WALLETS.find(w => w.option === option)
}

export const walletByKey = (key: string) => {
  return WALLETS.find(w => w.key === key)
}

// THORWallet and WalletConnect share one provider. After a connect, show the entry the user picked.
export const walletForProvider = (option: WalletOption) => {
  if (option === WalletOption.WALLETCONNECT && typeof window !== 'undefined') {
    const chosen = walletByKey(walletConnectChoice() ?? '')
    if (chosen) return chosen
  }
  return wallet(option)
}
