const WALLETCONNECT_CHOICE_KEY = 'tc-wc-wallet'

export type WalletConnectChoice = 'thorwallet' | 'walletconnect'

export function rememberWalletConnectChoice(key: WalletConnectChoice) {
  try {
    localStorage.setItem(WALLETCONNECT_CHOICE_KEY, key)
  } catch {
    // Private mode can refuse storage; the session still connects.
  }
}

export function walletConnectChoice(): WalletConnectChoice | undefined {
  try {
    const value = localStorage.getItem(WALLETCONNECT_CHOICE_KEY)
    return value === 'thorwallet' || value === 'walletconnect' ? value : undefined
  } catch {
    return undefined
  }
}

export function clearWalletConnectChoice() {
  try {
    localStorage.removeItem(WALLETCONNECT_CHOICE_KEY)
  } catch {
    // Ignore storage failures on disconnect.
  }
}
