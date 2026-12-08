import type { NewsItem, NewsPayload } from '@/lib/signals/types'

const FRESH_MS = 10 * 60 * 1000
const STALE_MS = 2 * 60 * 60 * 1000
const FEEDS: { source: string; url: string }[] = [
  { source: 'getmonero.org', url: 'https://www.getmonero.org/feed.xml' },
  { source: 'Monero Observer', url: 'https://monero.observer/feed-mini.xml' },
  { source: 'Revuo Monero', url: 'https://revuo-xmr.com/atom.xml' }
]

let memory: { at: number; items: NewsItem[] } | null = null
let inflight: Promise<NewsPayload> | null = null

function decodeEntity(entity: string): string {
  if (entity === '&amp;') return '&'
  if (entity === '&lt;') return '<'
  if (entity === '&gt;') return '>'
  if (entity === '&quot;') return '"'
  if (entity === '&apos;' || entity === '&#39;') return "'"
  return entity
}

/** One pass, so `&amp;lt;` stays `&lt;` and is not turned into a raw `<`. */
function decode(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:amp|lt|gt|quot|apos|#39);/g, decodeEntity)
    .replace(/\s+/g, ' ')
    .trim()
}

function tagText(block: string, name: string): string {
  const match = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'))
  if (match?.[1]) return decode(match[1]).slice(0, 400)
  if (name === 'link') {
    const href = block.match(/<link[^>]+href=["']([^"']+)["']/i)
    if (href?.[1] && href[1].startsWith('https://')) return href[1].slice(0, 400)
  }
  return ''
}

export function parseFeed(xml: string, source: string): NewsItem[] {
  const body = xml.slice(0, 500_000)
  const blocks = body.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) ?? []
  const items: NewsItem[] = []
  for (const block of blocks) {
    const title = tagText(block, 'title')
    if (!title) continue
    const link = tagText(block, 'link')
    const safeLink = link.startsWith('https://') || link.startsWith('http://') ? link : ''
    const published = tagText(block, 'pubDate') || tagText(block, 'published') || tagText(block, 'updated') || tagText(block, 'dc:date')
    const parsed = published ? Date.parse(published) : NaN
    const summary = (tagText(block, 'description') || tagText(block, 'summary') || tagText(block, 'content')).slice(0, 280)
    items.push({
      title: title.slice(0, 220),
      link: safeLink,
      source,
      publishedAt: Number.isFinite(parsed) ? new Date(parsed).toISOString() : null,
      summary
    })
  }
  return items
}

function dedupe(items: NewsItem[]): NewsItem[] {
  const seen = new Set<string>()
  const out: NewsItem[] = []
  const sorted = [...items].sort((a, b) => (Date.parse(b.publishedAt ?? '') || 0) - (Date.parse(a.publishedAt ?? '') || 0))
  for (const item of sorted) {
    const key = (item.link || item.title).toLowerCase().replace(/[#?].*/, '')
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(item)
    if (out.length >= 12) break
  }
  return out
}

async function readFeed(source: string, url: string): Promise<NewsItem[]> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml', 'user-agent': 'LeprechaunSwap/signals' },
      cache: 'no-store',
      redirect: 'manual',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000)
    })
    if (!res.ok || (res.status >= 300 && res.status < 400)) return []
    const text = await res.text()
    return parseFeed(text, source)
  } catch {
    return []
  }
}

async function load(): Promise<NewsPayload> {
  const groups = await Promise.all(FEEDS.map(feed => readFeed(feed.source, feed.url)))
  const items = dedupe(groups.flat())
  const now = Date.now()
  if (items.length) {
    memory = { at: now, items }
    return { ok: true, stale: false, fetchedAt: now, items }
  }
  if (memory && now - memory.at < STALE_MS) {
    return {
      ok: true,
      stale: true,
      fetchedAt: memory.at,
      items: memory.items,
      error: 'Live feeds did not answer. Showing the last saved headlines.'
    }
  }
  return { ok: false, stale: false, fetchedAt: null, items: [], error: 'Monero news feeds did not answer. No headlines are invented.' }
}

export function getSignalNews(): Promise<NewsPayload> {
  if (memory && Date.now() - memory.at < FRESH_MS) {
    return Promise.resolve({ ok: true, stale: false, fetchedAt: memory.at, items: memory.items })
  }
  if (inflight) return inflight
  inflight = load().finally(() => {
    inflight = null
  })
  return inflight
}
