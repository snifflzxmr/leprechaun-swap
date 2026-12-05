import assert from 'node:assert/strict'
import test from 'node:test'
import { fortuneIndex, fortuneSeed } from '../src/lib/fortune.ts'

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
