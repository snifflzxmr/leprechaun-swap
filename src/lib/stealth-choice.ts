// The Stealth choice lives in localStorage under this key and is never sent
// with a quote or a swap. `1` and `0` are explicit. Missing means "no choice",
// so Tor can default it on without fighting a visitor who turned it off.

export const STEALTH_STORAGE_KEY = 'leprechaun-stealth'

export type StealthChoice = { explicit: boolean; on: boolean }

export function readStealthChoice(storage: Pick<Storage, 'getItem'> | null): StealthChoice {
  if (!storage) return { explicit: false, on: false }
  try {
    const raw = storage.getItem(STEALTH_STORAGE_KEY)
    if (raw === '1') return { explicit: true, on: true }
    if (raw === '0') return { explicit: true, on: false }
  } catch {
    // A blocked storage API reads as "no choice".
  }
  return { explicit: false, on: false }
}

export function writeStealthChoice(storage: Pick<Storage, 'setItem'> | null, on: boolean) {
  if (!storage) return
  try {
    storage.setItem(STEALTH_STORAGE_KEY, on ? '1' : '0')
  } catch {
    // The toggle still updates this tab when storage is blocked.
  }
}
