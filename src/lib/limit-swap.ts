import { intervalToDuration } from 'date-fns'
import { blocksPerDay, blocksPerHour, blocksPerMinute, blocksToMilliseconds } from '@/lib/block-time'

// Reference-block counts at the 6s default. STREAMINGLIMITSWAPMAXAGE is stored in
// these blocks; thornode scales that stored value to the live interval when it
// enforces the cap. The pause check compares the raw mimir value with
// BLOCKS_PER_MINUTE, so "a minute or less" stays a minute after that scaling.
export const BLOCKS_PER_MINUTE = blocksPerMinute()
export const BLOCKS_PER_HOUR = blocksPerHour()
export const BLOCKS_PER_DAY = blocksPerDay()
export const BLOCKS_PER_3_DAYS = BLOCKS_PER_DAY * 3

export { blocksPerMinute, blocksPerHour, blocksPerDay }

export const blocksPer3Days = (blockTimeMs?: unknown) => blocksPerDay(blockTimeMs) * 3

// How often an open order and a pending refund are re-read from THORNode.
export const ORDER_POLL_MS = 15_000

// THORChain expires a limit order at `initial_block_height + interval`, where the interval comes
// from the memo and is capped by the STREAMINGLIMITSWAPMAXAGE mimir. Three days is the chain
// default and the fallback when mimir has not loaded yet.
export const DEFAULT_LIMIT_SWAP_MAX_AGE = BLOCKS_PER_3_DAYS

// Node operators pause limit orders by dropping STREAMINGLIMITSWAPMAXAGE to a handful of blocks
// rather than flipping ENABLEADVSWAPQUEUE. At a minute or less an order would expire about as soon
// as it is queued, so the limit flow is treated as unavailable.
export const MIN_LIMIT_SWAP_MAX_AGE = BLOCKS_PER_MINUTE

const blocksToMs = (blocks: number, blockTimeMs?: unknown) => blocksToMilliseconds(blocks, blockTimeMs)

export const blocksToDate = (blocks: number, blockTimeMs?: unknown, now = Date.now()) => new Date(now + blocksToMs(blocks, blockTimeMs))

export const blocksToDuration = (blocks: number, blockTimeMs?: unknown) => intervalToDuration({ start: 0, end: Math.max(0, blocksToMs(blocks, blockTimeMs)) })

export const formatBlockDuration = (blocks: number, blockTimeMs?: unknown) => {
  const { days = 0, hours = 0, minutes = 0 } = blocksToDuration(blocks, blockTimeMs)
  return [days && `${days}d`, hours && `${hours}h`, minutes && `${minutes}m`].filter(Boolean).join(' ') || '0m'
}
