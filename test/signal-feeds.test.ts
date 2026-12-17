import assert from 'node:assert/strict'
import test from 'node:test'
import type { SignalAssetId } from '../src/lib/signals/asset.ts'
import { feedChannel, renderAtom, renderRss, signalFeedEntries, signalGuid, type SignalStamp } from '../src/lib/signals/rss.ts'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 16)

function stamp(asset: SignalAssetId, day: number, signal: SignalStamp['signal'], score = 10, price = 100): SignalStamp {
  return { asset, at: NOW - day * DAY, signal, score, price }
}

test('a repeated call is one item and the guid stays on the day it changed', () => {
  const stamps = [
    stamp('btc', 10, 'HOLD', 1, 90),
    stamp('btc', 9, 'HOLD', 2, 91),
    stamp('btc', 8, 'HOLD', 3, 92),
    stamp('btc', 2, 'BUY', 40, 100),
    stamp('btc', 1, 'BUY', 41, 101),
    stamp('btc', 0, 'BUY', 42, 102)
  ]
  const entries = signalFeedEntries(stamps, { now: NOW, days: 120 })
  assert.deepEqual(
    entries.map(entry => entry.signal),
    ['BUY', 'HOLD']
  )
  assert.equal(entries[0]?.guid, signalGuid('btc', stamps[3]?.at ?? 0, 'BUY'))
  assert.equal(entries[0]?.guid, signalFeedEntries(stamps, { now: NOW })[0]?.guid)
  assert.equal(entries.filter(entry => entry.signal === 'BUY').length, 1)
  assert.match(entries[0]?.summary ?? '', /Score 40/)
  assert.match(entries[0]?.summary ?? '', /\$100/)
})

test('a long unchanged call is still published once, dated when it began', () => {
  const started = stamp('eth', 400, 'SELL', -20, 2000)
  const entries = signalFeedEntries(
    [started, stamp('eth', 3, 'SELL', -5, 2100), stamp('eth', 0, 'SELL', -4, 2200)],
    { now: NOW, days: 30 }
  )
  assert.equal(entries.length, 1)
  assert.equal(entries[0]?.guid, signalGuid('eth', started.at, 'SELL'))
  assert.equal(entries[0]?.signal, 'SELL')
})

test('rss and atom escape text and keep a stable guid', () => {
  const entries = signalFeedEntries([stamp('xmr', 1, 'HOLD', 0, 300), stamp('xmr', 0, 'SELL', -8, 280)], { now: NOW })
  const channel = feedChannel('xmr', entries, 'rss', NOW)
  const rss = renderRss(channel)
  const atom = renderAtom(feedChannel('xmr', entries, 'atom', NOW))
  assert.match(rss, /<\?xml version="1.0" encoding="UTF-8"\?>/)
  assert.match(rss, /<rss version="2.0">/)
  assert.match(rss, /application\/rss\+xml|isPermaLink="false"/)
  assert.match(rss, new RegExp(entries[0]?.guid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') ?? 'missing'))
  assert.match(rss, /cannot swap XMR/)
  assert.doesNotMatch(rss, /<script/)
  assert.match(atom, /<feed xmlns="http:\/\/www.w3.org\/2005\/Atom">/)
  assert.match(atom, /<link href="https:\/\/www\.leprechaunswap\.io\/signals\/xmr\/feed\.atom" rel="self"\/>/)
  assert.match(atom, /<id>tag:leprechaunswap\.io,2026:signal:xmr:/)

  const hostile = signalFeedEntries([{ asset: 'btc', at: NOW, signal: 'HOLD', score: 1, price: 1 }], { now: NOW })
  const xml = renderRss({
    ...feedChannel('btc', hostile, 'rss', NOW),
    title: 'A & B <signals>',
    entries: hostile.map(entry => ({ ...entry, summary: 'price < 1 & "up"' }))
  })
  assert.match(xml, /A &amp; B &lt;signals&gt;/)
  assert.match(xml, /price &lt; 1 &amp; &quot;up&quot;/)
  assert.doesNotMatch(xml, /price < 1/)
})

test('a zano item names the private route and does not call it a THORChain swap', () => {
  const entries = signalFeedEntries([stamp('zano', 1, 'HOLD', 3, 2.17)], { now: NOW })
  assert.equal(entries.length, 1)
  assert.match(entries[0]?.summary ?? '', /kyc\.rip/)
  assert.match(entries[0]?.summary ?? '', /not a THORChain swap/)
  assert.equal(/swaps are live/i.test(entries[0]?.summary ?? ''), false)
  const rss = renderRss(feedChannel('zano', entries, 'rss', NOW))
  assert.match(rss, /signals\/zano/)
  assert.match(rss, /kyc\.rip/)
})

test('the combined feed orders newer calls first and caps each coin', () => {
  const stamps: SignalStamp[] = []
  for (let day = 0; day < 12; day++) {
    stamps.push(stamp('btc', day, day % 2 === 0 ? 'BUY' : 'SELL', day, 10 + day))
    stamps.push(stamp('ltc', day, 'HOLD', 0, 50))
  }
  const entries = signalFeedEntries(stamps, { now: NOW, days: 30, limit: 3 })
  const btc = entries.filter(entry => entry.asset === 'btc')
  assert.equal(btc.length, 3)
  assert.ok((btc[0]?.at ?? 0) > (btc[1]?.at ?? 0))
  assert.equal(entries.filter(entry => entry.asset === 'ltc').length, 1)
})
