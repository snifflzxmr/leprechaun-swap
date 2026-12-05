// Clover progress. The only store is localStorage on this device. Nothing here
// is attached to a quote, a track call, or any other request.

export const ACHIEVEMENT_IDS = [
  'first-swap',
  'ten-swaps',
  'first-cross-chain',
  'first-stealth',
  'onion',
  'fortune',
  'plasma',
  'memoless'
] as const

export type AchievementId = (typeof ACHIEVEMENT_IDS)[number]

export const CLOVER_STORAGE_KEY = 'leprechaun-clovers'

export type SwapEvent = {
  uid: string
  isSwap: boolean
  crossChain: boolean
}

export type SwapContext = { stealth?: boolean; memoless?: boolean }

export type CloverProgress = {
  swapUids: string[]
  ignored: string[]
  contexts: Record<string, SwapContext>
  crossChain: boolean
  stealth: boolean
  memoless: boolean
  onion: boolean
  fortune: boolean
  plasma: boolean
}

const IGNORED_CAP = 500

export function emptyProgress(): CloverProgress {
  return {
    swapUids: [],
    ignored: [],
    contexts: {},
    crossChain: false,
    stealth: false,
    memoless: false,
    onion: false,
    fortune: false,
    plasma: false
  }
}

function list(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

export function parseProgress(raw: string | null): CloverProgress {
  if (!raw) return emptyProgress()
  try {
    const data = JSON.parse(raw) as Partial<CloverProgress>
    const contexts: Record<string, SwapContext> = {}
    if (data.contexts && typeof data.contexts === 'object') {
      for (const [uid, ctx] of Object.entries(data.contexts)) {
        if (!ctx || typeof ctx !== 'object') continue
        contexts[uid] = {
          stealth: !!(ctx as SwapContext).stealth,
          memoless: !!(ctx as SwapContext).memoless
        }
      }
    }
    return {
      swapUids: list(data.swapUids),
      ignored: list(data.ignored).slice(-IGNORED_CAP),
      contexts,
      crossChain: !!data.crossChain,
      stealth: !!data.stealth,
      memoless: !!data.memoless,
      onion: !!data.onion,
      fortune: !!data.fortune,
      plasma: !!data.plasma
    }
  } catch {
    return emptyProgress()
  }
}

export function absorb(progress: CloverProgress, events: readonly SwapEvent[]): CloverProgress {
  const ignored = new Set(progress.ignored)
  const seen = new Set(progress.swapUids)
  const swapUids = [...progress.swapUids]
  let crossChain = progress.crossChain
  let stealth = progress.stealth
  let memoless = progress.memoless

  for (const event of events) {
    if (!event.isSwap || !event.uid || ignored.has(event.uid) || seen.has(event.uid)) continue
    seen.add(event.uid)
    swapUids.push(event.uid)
    if (event.crossChain) crossChain = true
    const context = progress.contexts[event.uid]
    if (context?.stealth) stealth = true
    if (context?.memoless) memoless = true
  }

  return { ...progress, swapUids, crossChain, stealth, memoless }
}

export function unlocks(progress: CloverProgress): Record<AchievementId, boolean> {
  return {
    'first-swap': progress.swapUids.length >= 1,
    'ten-swaps': progress.swapUids.length >= 10,
    'first-cross-chain': progress.crossChain,
    'first-stealth': progress.stealth,
    onion: progress.onion,
    fortune: progress.fortune,
    plasma: progress.plasma,
    memoless: progress.memoless
  }
}

export function rememberContext(progress: CloverProgress, uid: string, context: SwapContext): CloverProgress {
  return { ...progress, contexts: { ...progress.contexts, [uid]: context } }
}

export function withFlag(progress: CloverProgress, flag: 'onion' | 'fortune' | 'plasma'): CloverProgress {
  if (progress[flag]) return progress
  return { ...progress, [flag]: true }
}

export function clearProgress(progress: CloverProgress, currentUids: readonly string[]): CloverProgress {
  const ignored = [...progress.ignored, ...progress.swapUids, ...currentUids].filter(Boolean).slice(-IGNORED_CAP)
  return { ...emptyProgress(), ignored }
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function loadProgress(): CloverProgress {
  const store = storage()
  if (!store) return emptyProgress()
  try {
    return parseProgress(store.getItem(CLOVER_STORAGE_KEY))
  } catch {
    return emptyProgress()
  }
}

export function saveProgress(progress: CloverProgress) {
  const store = storage()
  if (!store) return
  try {
    store.setItem(CLOVER_STORAGE_KEY, JSON.stringify(progress))
  } catch {
    return
  }
  window.dispatchEvent(new Event('leprechaun-clovers'))
}

export function sameProgress(left: CloverProgress, right: CloverProgress): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

export function syncFromTransactions(events: readonly SwapEvent[]): CloverProgress {
  const current = loadProgress()
  const next = absorb(current, events)
  if (!sameProgress(current, next)) saveProgress(next)
  return next
}

export function rememberSwapContext(uid: string, context: SwapContext) {
  const current = loadProgress()
  saveProgress(rememberContext(current, uid, context))
}

export function noteFlag(flag: 'onion' | 'fortune' | 'plasma') {
  const current = loadProgress()
  const next = withFlag(current, flag)
  if (next !== current) saveProgress(next)
}
