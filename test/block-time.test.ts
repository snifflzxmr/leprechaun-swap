import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_BLOCK_TIME_MS,
  blockHeightToDate,
  blockTimeMsFromMimir,
  blockTimeMsFromValue,
  blocksPerHour,
  blocksPerMinute,
  blocksPerYear,
  formatBlockPace,
  rescaleBlockCount,
  resolveBlockTimeMs,
  scaleReferenceBlocks
} from '../src/lib/block-time.ts'
import { BLOCKS_PER_3_DAYS, BLOCKS_PER_HOUR, BLOCKS_PER_MINUTE, blocksToDate, formatBlockDuration } from '../src/lib/limit-swap.ts'

const NOW = 1_700_000_000_000

test('an unset, invalid, or missing block time falls back to 6000ms', () => {
  assert.equal(DEFAULT_BLOCK_TIME_MS, 6_000)
  assert.equal(blockTimeMsFromValue(undefined), null)
  assert.equal(blockTimeMsFromValue(null), null)
  assert.equal(blockTimeMsFromValue(0), null)
  assert.equal(blockTimeMsFromValue(-1), null)
  assert.equal(blockTimeMsFromValue(Number.NaN), null)
  assert.equal(blockTimeMsFromValue(Number.POSITIVE_INFINITY), null)
  assert.equal(blockTimeMsFromValue(1.5), null)
  assert.equal(blockTimeMsFromValue(''), null)
  assert.equal(blockTimeMsFromValue('nope'), null)
  assert.equal(blockTimeMsFromValue(60 * 60 * 1000 + 1), null)
  assert.equal(blockTimeMsFromMimir(undefined), 6_000)
  assert.equal(blockTimeMsFromMimir({}), 6_000)
  assert.equal(blockTimeMsFromMimir({ BLOCKTIMEMS: 0 }), 6_000)
  assert.equal(blockTimeMsFromMimir({ BLOCKTIMEMS: -1 }), 6_000)
  assert.equal(blockTimeMsFromMimir({ BLOCKTIMEMS: 'soon' }), 6_000)
  assert.equal(resolveBlockTimeMs(null), 6_000)
  assert.equal(resolveBlockTimeMs({}), 6_000)
  assert.equal(resolveBlockTimeMs({ blockTimeMs: undefined, mimir: undefined }), 6_000)
  assert.equal(resolveBlockTimeMs({ blockTimeMs: 0, mimir: { BLOCKTIMEMS: -1 } }), 6_000)
  assert.equal(resolveBlockTimeMs({ mimir: { HALTTRADING: 0 } }), 6_000)
})

test('a live interval wins over the voted BLOCKTIMEMS target', () => {
  assert.equal(blockTimeMsFromValue(5000), 5000)
  assert.equal(blockTimeMsFromValue('5000'), 5000)
  assert.equal(blockTimeMsFromMimir({ BLOCKTIMEMS: 5000 }), 5000)
  assert.equal(blockTimeMsFromMimir({ BLOCKTIMEMS: '1500' }), 1500)
  assert.equal(resolveBlockTimeMs({ blockTimeMs: 5000, mimir: { BLOCKTIMEMS: 2000 } }), 5000)
  assert.equal(resolveBlockTimeMs({ blockTimeMs: 0, mimir: { BLOCKTIMEMS: 5000 } }), 5000)
  assert.equal(resolveBlockTimeMs({ blockTimeMs: 'nope', mimir: { BLOCKTIMEMS: 4000 } }), 4000)
})

test('block heights become dates at the live interval', () => {
  const atDefault = blockHeightToDate(1_100, 1_000, 6_000, NOW)
  const atFive = blockHeightToDate(1_100, 1_000, 5_000, NOW)
  assert.equal(atDefault?.getTime(), NOW + 100 * 6_000)
  assert.equal(atFive?.getTime(), NOW + 100 * 5_000)
  assert.equal(blockHeightToDate(1_100, 1_000, undefined, NOW)?.getTime(), NOW + 100 * 6_000)
  assert.equal(blockHeightToDate(1_100, 1_000, -1, NOW)?.getTime(), NOW + 100 * 6_000)
  assert.equal(blockHeightToDate(0, 1_000, 5_000, NOW), null)
  assert.equal(blockHeightToDate(1_100, 0, 5_000, NOW), null)
  // A name that already expired is a date in the past, not a missing one.
  assert.equal(blockHeightToDate(900, 1_000, 6_000, NOW)?.getTime(), NOW - 100 * 6_000)
})

test('limit-order durations stay on the wall clock when the interval changes', () => {
  assert.equal(BLOCKS_PER_MINUTE, 10)
  assert.equal(BLOCKS_PER_HOUR, 600)
  assert.equal(BLOCKS_PER_3_DAYS, 43_200)
  assert.equal(blocksPerMinute(), 10)
  assert.equal(blocksPerHour(), 600)
  assert.equal(blocksPerHour(5_000), 720)
  assert.equal(blocksPerYear(), 5_256_000)
  assert.equal(blocksPerYear(3_000), 10_512_000)
  assert.equal(formatBlockDuration(600), '1h')
  assert.equal(formatBlockDuration(14_400), '1d')
  assert.equal(formatBlockDuration(43_200), '3d')
  assert.equal(formatBlockDuration(600, 5_000), '50m')
  assert.equal(blocksToDate(600, 6_000, NOW).getTime(), NOW + 3_600_000)
  assert.equal(blocksToDate(720, 5_000, NOW).getTime(), NOW + 3_600_000)
  assert.equal(rescaleBlockCount(600, 6_000, 5_000), 720)
  assert.equal(formatBlockPace(6_000), '6 seconds')
  assert.equal(formatBlockPace(undefined), '6 seconds')
  assert.equal(formatBlockPace(1_000), '1 second')
  assert.equal(formatBlockPace(1_500), '1.5 seconds')
})

test('a stored reference-block cap scales up with a shorter block, and 0 stays 0', () => {
  assert.equal(scaleReferenceBlocks(43_200, 6_000), 43_200)
  assert.equal(scaleReferenceBlocks(43_200, undefined), 43_200)
  assert.equal(scaleReferenceBlocks(43_200, 5_000), 51_840)
  assert.equal(scaleReferenceBlocks(10, 3_000), 20)
  assert.equal(scaleReferenceBlocks(0, 3_000), 0)
  assert.equal(scaleReferenceBlocks(-1, 3_000), -1)
})
