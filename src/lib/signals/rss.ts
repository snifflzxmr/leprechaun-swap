import { AppConfig } from '@/config'
import { signalAsset, type SignalAssetId } from '@/lib/signals/asset'
import { formatPrice } from '@/lib/signals/format'
import type { SignalSide } from '@/lib/signals/types'

const DAY_MS = 86_400_000

export type SignalStamp = {
  asset: SignalAssetId
  at: number
  signal: SignalSide
  score: number
  price: number
}

export type FeedEntry = {
  asset: SignalAssetId
  ticker: string
  name: string
  pageUrl: string
  at: number
  signal: SignalSide
  score: number
  price: number
  guid: string
  title: string
  summary: string
}

export type FeedChannel = {
  title: string
  link: string
  self: string
  description: string
  updated: number
  entries: FeedEntry[]
}

export function signalFeedPaths(id: SignalAssetId | 'all'): { rss: string; atom: string } {
  const base = id === 'all' ? '/signals' : `/signals/${id}`
  return { rss: `${base}/feed.xml`, atom: `${base}/feed.atom` }
}

/** Stable tag URI. The date is the bar where the call changed, so a repeat of the same call is not a new item. */
export function signalGuid(asset: string, at: number, signal: string): string {
  const day = new Date(at).toISOString().slice(0, 10)
  return `tag:leprechaunswap.io,2026:signal:${asset}:${day}:${signal}`
}

function summaryFor(stamp: SignalStamp, name: string, ticker: string): string {
  const price = formatPrice(stamp.price, 'usd')
  const score = Math.round(stamp.score)
  const extra =
    stamp.asset === 'xmr'
      ? ' Leprechaun Swap cannot swap XMR.'
      : stamp.asset === 'zano'
        ? ' ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap.'
        : ''
  return `${name} (${ticker}) swing reading: ${stamp.signal}. Score ${score}. Price ${price}. Educational only. This is not financial advice and this feed does not place an order.${extra}`
}

function entryFrom(stamp: SignalStamp): FeedEntry {
  const asset = signalAsset(stamp.asset)
  const ticker = stamp.asset === 'base' ? 'Base ETH' : asset.ticker
  return {
    asset: stamp.asset,
    ticker,
    name: asset.name,
    pageUrl: `${AppConfig.baseUrl}${asset.pagePath}`,
    at: stamp.at,
    signal: stamp.signal,
    score: stamp.score,
    price: stamp.price,
    guid: signalGuid(stamp.asset, stamp.at, stamp.signal),
    title: `${ticker} ${stamp.signal}`,
    summary: summaryFor(stamp, asset.name, ticker)
  }
}

/**
 * One item per call change. Days that repeat the previous call are omitted, so
 * a reader that stores the guid does not see the same state again. A call that
 * has not changed inside the window is still published once, dated on the bar
 * it began.
 */
export function signalFeedEntries(stamps: SignalStamp[], options?: { days?: number; limit?: number; now?: number }): FeedEntry[] {
  const days = options?.days ?? 120
  const limit = options?.limit ?? 40
  const now = options?.now ?? Date.now()
  const cutoff = now - days * DAY_MS
  const byAsset = new Map<SignalAssetId, SignalStamp[]>()
  for (const stamp of stamps) {
    if (!Number.isFinite(stamp.at) || !Number.isFinite(stamp.price) || !(stamp.price > 0)) continue
    const list = byAsset.get(stamp.asset) ?? []
    list.push(stamp)
    byAsset.set(stamp.asset, list)
  }
  const entries: FeedEntry[] = []
  for (const list of byAsset.values()) {
    const ordered = [...list].sort((a, b) => a.at - b.at)
    const flips: SignalStamp[] = []
    let previous: SignalSide | null = null
    for (const stamp of ordered) {
      if (previous !== stamp.signal) flips.push(stamp)
      previous = stamp.signal
    }
    let kept = flips.filter(stamp => stamp.at >= cutoff && stamp.at <= now + DAY_MS)
    if (!kept.length && flips.length) kept = [flips[flips.length - 1] as SignalStamp]
    if (kept.length > limit) kept = kept.slice(-limit)
    for (const stamp of kept) entries.push(entryFrom(stamp))
  }
  return entries.sort((a, b) => b.at - a.at || a.asset.localeCompare(b.asset))
}

export function feedChannel(id: SignalAssetId | 'all', entries: FeedEntry[], kind: 'rss' | 'atom', now = Date.now()): FeedChannel {
  const paths = signalFeedPaths(id)
  const self = `${AppConfig.baseUrl}${kind === 'atom' ? paths.atom : paths.rss}`
  if (id === 'all') {
    return {
      title: 'Leprechaun Swap signals',
      link: `${AppConfig.baseUrl}/signals/all`,
      self,
      description:
        'Educational buy, sell, and hold readings for the coins on Leprechaun Swap. Not financial advice. Leprechaun Swap cannot swap XMR. ZANO on the swap form is a third-party route via kyc.rip, not a THORChain swap.',
      updated: entries[0]?.at ?? now,
      entries
    }
  }
  const asset = signalAsset(id)
  return {
    title: `${asset.pageTitle} — Leprechaun Swap`,
    link: `${AppConfig.baseUrl}${asset.pagePath}`,
    self,
    description: `${asset.pageDescription} Items appear when the swing call changes.`,
    updated: entries[0]?.at ?? now,
    entries
  }
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}

export function renderRss(channel: FeedChannel): string {
  const items = channel.entries
    .map(entry => {
      const when = new Date(entry.at).toUTCString()
      return `    <item>
      <title>${escapeXml(entry.title)}</title>
      <link>${escapeXml(entry.pageUrl)}</link>
      <guid isPermaLink="false">${escapeXml(entry.guid)}</guid>
      <pubDate>${escapeXml(when)}</pubDate>
      <description>${escapeXml(entry.summary)}</description>
    </item>`
    })
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(channel.title)}</title>
    <link>${escapeXml(channel.link)}</link>
    <description>${escapeXml(channel.description)}</description>
    <language>en</language>
    <lastBuildDate>${escapeXml(new Date(channel.updated).toUTCString())}</lastBuildDate>
${items}
  </channel>
</rss>
`
}

export function renderAtom(channel: FeedChannel): string {
  const items = channel.entries
    .map(entry => {
      const when = new Date(entry.at).toISOString()
      return `  <entry>
    <title>${escapeXml(entry.title)}</title>
    <link href="${escapeXml(entry.pageUrl)}" rel="alternate"/>
    <id>${escapeXml(entry.guid)}</id>
    <updated>${escapeXml(when)}</updated>
    <summary>${escapeXml(entry.summary)}</summary>
  </entry>`
    })
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeXml(channel.title)}</title>
  <link href="${escapeXml(channel.self)}" rel="self"/>
  <link href="${escapeXml(channel.link)}" rel="alternate"/>
  <id>${escapeXml(channel.self)}</id>
  <updated>${escapeXml(new Date(channel.updated).toISOString())}</updated>
  <subtitle>${escapeXml(channel.description)}</subtitle>
${items}
</feed>
`
}
