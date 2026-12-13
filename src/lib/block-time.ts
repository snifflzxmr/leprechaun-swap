// THORChain block interval. Thornode 3.22.0 lets nodes vote a new interval with
// the BLOCKTIMEMS mimir (milliseconds). While that vote is unset the chain
// still produces a block every 6 seconds.
//
// Two numbers exist once a vote is in:
// - BLOCKTIMEMS on /thorchain/mimir is the target the nodes voted.
// - block_time_ms on /thorchain/network and /thorchain/constants is the
//   interval the chain is actually using. A vote is latched on the next block
//   and rate-limited (at most half or double per churn), so the target and the
//   live interval can disagree for days. Block heights, memo intervals and
//   time_to_expiry_blocks are counts of that live interval.
//
// Stored duration mimirs (STREAMINGLIMITSWAPMAXAGE and the rest) stay in
// reference blocks of the 6s default. The chain multiplies them by
// 6000 / block_time_ms, rounding up, when it enforces them. 0 and negative
// values are left alone.

export const DEFAULT_BLOCK_TIME_MS = 6_000

export const BLOCK_TIME_MIMIR_KEY = 'BLOCKTIMEMS'

// A garbage payload (0, the unset sentinel -1, a non-integer, a multi-hour
// value) is not a block interval. An hour is far above the 1.5s–10s vote
// range and the half/double steps away from it, and it keeps a bad value from
// pushing a THORName date past what Date can represent.
const MAX_BLOCK_TIME_MS = 60 * 60 * 1000

export function blockTimeMsFromValue(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
  if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > MAX_BLOCK_TIME_MS) return null
  return parsed
}

export function blockTimeMsFromMimir(mimir: unknown): number {
  if (!mimir || typeof mimir !== 'object') return DEFAULT_BLOCK_TIME_MS
  return blockTimeMsFromValue((mimir as Record<string, unknown>)[BLOCK_TIME_MIMIR_KEY]) ?? DEFAULT_BLOCK_TIME_MS
}

// Prefer the chain's reported live interval. Fall through to the voted target
// when the network document has not arrived or does not carry a usable value,
// and to 6s when neither source has one.
export function resolveBlockTimeMs(input?: { blockTimeMs?: unknown; mimir?: unknown } | null): number {
  if (input) {
    const reported = blockTimeMsFromValue(input.blockTimeMs)
    if (reported != null) return reported
    if (input.mimir != null) return blockTimeMsFromMimir(input.mimir)
  }
  return DEFAULT_BLOCK_TIME_MS
}

export function blocksToMilliseconds(blocks: number, blockTimeMs?: unknown): number {
  if (!Number.isFinite(blocks)) return 0
  const step = blockTimeMsFromValue(blockTimeMs) ?? DEFAULT_BLOCK_TIME_MS
  return blocks * step
}

export function millisecondsToBlocks(ms: number, blockTimeMs?: unknown): number {
  if (!Number.isFinite(ms)) return 0
  const step = blockTimeMsFromValue(blockTimeMs) ?? DEFAULT_BLOCK_TIME_MS
  return Math.round(ms / step)
}

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const YEAR_MS = 365 * DAY_MS

export const blocksPerMinute = (blockTimeMs?: unknown) => millisecondsToBlocks(MINUTE_MS, blockTimeMs)
export const blocksPerHour = (blockTimeMs?: unknown) => millisecondsToBlocks(HOUR_MS, blockTimeMs)
export const blocksPerDay = (blockTimeMs?: unknown) => millisecondsToBlocks(DAY_MS, blockTimeMs)
export const blocksPerYear = (blockTimeMs?: unknown) => millisecondsToBlocks(YEAR_MS, blockTimeMs)

// Reference blocks of a stored duration, scaled to the live interval the way
// thornode scales duration constants: multiply by default / effective, round up.
export function scaleReferenceBlocks(referenceBlocks: number, blockTimeMs?: unknown): number {
  if (!Number.isFinite(referenceBlocks) || referenceBlocks <= 0) return referenceBlocks
  const step = blockTimeMsFromValue(blockTimeMs) ?? DEFAULT_BLOCK_TIME_MS
  if (step === DEFAULT_BLOCK_TIME_MS) return referenceBlocks
  return Math.ceil((referenceBlocks * DEFAULT_BLOCK_TIME_MS) / step)
}

// Keep the wall-clock length of a block count when the interval changes.
export function rescaleBlockCount(blocks: number, fromMs: unknown, toMs: unknown): number {
  return millisecondsToBlocks(blocksToMilliseconds(blocks, fromMs), toMs)
}

export function blockHeightToDate(targetHeight: number, currentBlock: number, blockTimeMs?: unknown, now = Date.now()): Date | null {
  if (!targetHeight || !currentBlock) return null
  return new Date(now + (targetHeight - currentBlock) * (blockTimeMsFromValue(blockTimeMs) ?? DEFAULT_BLOCK_TIME_MS))
}

// "6 seconds" at the default, "1 second" at 1000ms, "1.5 seconds" at 1500ms.
export function formatBlockPace(blockTimeMs?: unknown): string {
  const ms = blockTimeMsFromValue(blockTimeMs) ?? DEFAULT_BLOCK_TIME_MS
  const seconds = ms / 1000
  const shown = Number.isInteger(seconds) ? String(seconds) : String(Math.round(seconds * 10) / 10)
  return shown === '1' ? '1 second' : `${shown} seconds`
}
