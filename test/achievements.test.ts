import assert from 'node:assert/strict'
import test from 'node:test'
import {
  absorb,
  clearProgress,
  emptyProgress,
  parseProgress,
  rememberContext,
  unlocks,
  withFlag,
  type SwapEvent
} from '../src/lib/achievements.ts'
import { readStealthChoice, writeStealthChoice } from '../src/lib/stealth-choice.ts'
import { fortuneIndex, fortuneSeed } from '../src/lib/fortune.ts'

const swap = (uid: string, crossChain = true): SwapEvent => ({ uid, isSwap: true, crossChain })

test('swaps, cross-chain, stealth, and memoless unlock only from local events', () => {
  let progress = emptyProgress()
  progress = rememberContext(progress, 'a', { stealth: true, memoless: false })
  progress = rememberContext(progress, 'b', { memoless: true })
  progress = absorb(progress, [swap('a'), swap('b', false), { uid: 'c', isSwap: false, crossChain: true }])
  const got = unlocks(progress)
  assert.equal(got['first-swap'], true)
  assert.equal(got['ten-swaps'], false)
  assert.equal(got['first-cross-chain'], true)
  assert.equal(got['first-stealth'], true)
  assert.equal(got.memoless, true)
  assert.equal(progress.swapUids.length, 2)
})

test('ten swaps counts distinct swap ids and ignores sends', () => {
  const events = Array.from({ length: 10 }, (_, i) => swap(`s${i}`, false))
  events.push({ uid: 'send', isSwap: false, crossChain: true })
  const progress = absorb(emptyProgress(), events)
  assert.equal(unlocks(progress)['ten-swaps'], true)
  assert.equal(progress.swapUids.length, 10)
  const again = absorb(progress, events)
  assert.equal(again.swapUids.length, 10)
})

test('clearing forgets the clovers and does not count the same swaps again', () => {
  const progress = withFlag(absorb(emptyProgress(), [swap('a')]), 'plasma')
  const cleared = clearProgress(progress, ['a', 'later'])
  assert.equal(unlocks(cleared).plasma, false)
  assert.equal(unlocks(cleared)['first-swap'], false)
  const after = absorb(cleared, [swap('a'), swap('fresh')])
  assert.deepEqual(after.swapUids, ['fresh'])
})

test('stored progress that is not JSON does not throw', () => {
  assert.deepEqual(parseProgress('nope'), emptyProgress())
  assert.equal(parseProgress(null).swapUids.length, 0)
})

test('stealth storage treats only 1 and 0 as a choice', () => {
  const mem = new Map<string, string>()
  const storage = {
    getItem: (key: string) => mem.get(key) ?? null,
    setItem: (key: string, value: string) => {
      mem.set(key, value)
    }
  }
  assert.deepEqual(readStealthChoice(storage), { explicit: false, on: false })
  writeStealthChoice(storage, true)
  assert.deepEqual(readStealthChoice(storage), { explicit: true, on: true })
  writeStealthChoice(storage, false)
  assert.deepEqual(readStealthChoice(storage), { explicit: true, on: false })
  assert.deepEqual(readStealthChoice(null), { explicit: false, on: false })
})

test('fortune index stays inside the line list and ignores addresses', () => {
  const seed = fortuneSeed({
    amountFrom: '0.1',
    tickerFrom: 'BTC',
    chainFrom: 'Bitcoin',
    amountTo: '1.4',
    tickerTo: 'ETH',
    chainTo: 'Ethereum'
  })
  assert.equal(seed.includes('bc1'), false)
  const index = fortuneIndex(seed, 6)
  assert.ok(index >= 0 && index < 6)
  assert.equal(fortuneIndex(seed, 6), index)
  assert.equal(fortuneIndex('x', 1), 0)
})
