import { createJSONStorage, type StateStorage } from 'zustand/middleware'

// In-flight swap state may survive a refresh of this tab. It must not be written
// on the server (a shared store would mix visitors) and it must not use
// localStorage, which would keep addresses and hashes after the tab closes.
const emptyStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
}

const sessionOrEmpty = (): StateStorage => (typeof window === 'undefined' ? emptyStorage : window.sessionStorage)

export const sessionJsonStorage = () => createJSONStorage(sessionOrEmpty)

const TX_KEY = 'tc-transactions'
const REPLACEMENT_KEY = 'tc-replacement-order'
const REFERRAL_KEY = 'tc:referral'
const TERMINAL = new Set(['completed', 'failed', 'expired', 'refunded'])

// Older builds kept swap history and a referral in localStorage. Copy only an
// unfinished swap (and a parked limit-order replacement) into this tab, then
// delete the durable copies. Safe to call more than once.
export function migrateLegacyBrowserStorage() {
  if (typeof window === 'undefined') return

  try {
    const raw = localStorage.getItem(TX_KEY)
    if (raw && !sessionStorage.getItem(TX_KEY)) {
      const parsed = JSON.parse(raw) as { state?: { transactions?: { status?: string }[] } }
      const transactions = (parsed?.state?.transactions ?? []).filter(tx => tx && !TERMINAL.has(String(tx.status)))
      if (transactions.length > 0) {
        sessionStorage.setItem(TX_KEY, JSON.stringify({ state: { transactions }, version: 2 }))
      }
    }
  } catch {
    // A corrupt history is dropped rather than kept.
  }

  try {
    const raw = localStorage.getItem(REPLACEMENT_KEY)
    if (raw && !sessionStorage.getItem(REPLACEMENT_KEY)) sessionStorage.setItem(REPLACEMENT_KEY, raw)
  } catch {
    // A corrupt parked order is dropped.
  }

  try {
    localStorage.removeItem(TX_KEY)
    localStorage.removeItem(REPLACEMENT_KEY)
    localStorage.removeItem(REFERRAL_KEY)
  } catch {
    // Private mode or storage disabled.
  }
}

migrateLegacyBrowserStorage()
