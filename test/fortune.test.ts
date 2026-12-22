import assert from 'node:assert/strict'
import test from 'node:test'
import { fortuneIndex, fortuneSeed, fortuneTheme } from '../src/lib/fortune.ts'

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

test('each theme keeps its own palette', () => {
  assert.equal(fortuneTheme('dark'), 'forest')
  assert.equal(fortuneTheme('plasma'), 'plasma')
  assert.equal(fortuneTheme('tor'), 'tor')
  assert.equal(fortuneTheme('monero'), 'monero')
  assert.equal(fortuneTheme('cannabis'), 'cannabis')
  assert.equal(fortuneTheme('psilocybin'), 'psilocybin')
  assert.equal(fortuneTheme(undefined), 'forest')
})
