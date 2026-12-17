import { CDN, NO_STORE_HEADERS, publicCdnHeaders } from '@/lib/cdn-cache'
import { SIGNAL_ASSET_IDS, parseSignalAsset, type SignalAssetId } from '@/lib/signals/asset'
import { loadSignalStamps } from '@/lib/signals/feed-history'
import { feedChannel, renderAtom, renderRss, signalFeedEntries } from '@/lib/signals/rss'

const EMPTY = 'No public price history answered. Nothing in this feed is invented.'

export async function signalFeedResponse(assetRaw: string | null, kind: 'rss' | 'atom'): Promise<Response> {
  const wantsAll = !assetRaw || assetRaw === 'all'
  const asset = wantsAll ? null : parseSignalAsset(assetRaw)
  if (!wantsAll && !asset) {
    return new Response('Unknown signal asset.\n', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8', ...NO_STORE_HEADERS }
    })
  }
  const ids: SignalAssetId[] = asset ? [asset] : [...SIGNAL_ASSET_IDS]
  let stamps: Awaited<ReturnType<typeof loadSignalStamps>> = []
  try {
    stamps = await loadSignalStamps(ids)
  } catch {
    stamps = []
  }
  const entries = signalFeedEntries(stamps)
  const channel = feedChannel(asset ?? 'all', entries, kind)
  if (!entries.length) channel.description = `${channel.description} ${EMPTY}`
  const body = kind === 'atom' ? renderAtom(channel) : renderRss(channel)
  return new Response(body, {
    headers: {
      'content-type': kind === 'atom' ? 'application/atom+xml; charset=utf-8' : 'application/rss+xml; charset=utf-8',
      ...publicCdnHeaders(CDN.feed)
    }
  })
}
