import assert from 'node:assert/strict'
import test from 'node:test'
import { readStealthChoice, writeStealthChoice } from '../src/lib/stealth-choice.ts'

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
