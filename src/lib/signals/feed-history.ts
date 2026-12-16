import { SIGNAL_ASSET_IDS, pricedAsset, signalAsset, type SignalAssetId } from '@/lib/signals/asset'
import { candlesFromCoinGecko, candlesFromKraken } from '@/lib/signals/parse'
import { signalSeries } from '@/lib/signals/score'
import type { SignalStamp } from '@/lib/signals/rss'
import type { Candle } from '@/lib/signals/types'

const FRESH_MS = 10 * 60 * 1000
const STALE_MS = 6 * 60 * 60 * 1000

let active = 0
const waiters: (() => void)[] = []

function occupy(): Promise<() => void> {
  return new Promise(resolve => {
    const take = () => {
      active += 1
      resolve(() => {
        active -= 1
        const next = waiters.shift()
        if (next) next()
      })
    }
    if (active < 3) take()
    else waiters.push(take)
  })
}

async function readJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/signals' },
      cache: 'no-store',
      redirect: 'manual',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000)
    })
    if (!res.ok || (res.status >= 300 && res.status < 400)) return null
    return (await res.json()) as unknown
  } catch {
    return null
  }
}

async function candlesFor(id: SignalAssetId): Promise<Candle[] | null> {
  const asset = signalAsset(pricedAsset(id))
  const pair = asset.pairs.usd
  const release = await occupy()
  try {
    if (pair) {
      const body = await readJson(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=1440`)
      const candles = candlesFromKraken(body, 'usd')
      if (candles && candles.length >= 40) return candles
    }
    const body = await readJson(`https://api.coingecko.com/api/v3/coins/${asset.geckoId}/market_chart?vs_currency=usd&days=365&interval=daily`)
    return candlesFromCoinGecko(body, 'usd')
  } finally {
    release()
  }
}

function stampsFrom(id: SignalAssetId, candles: Candle[]): SignalStamp[] {
  const series = signalSeries({ candles, risk: 'normal', timeframe: 'swing', barHours: 24, asset: id, stale: false })
  const stamps: SignalStamp[] = []
  for (let index = 0; index < candles.length; index++) {
    const reading = series[index]
    const candle = candles[index]
    if (!reading || !candle) continue
    stamps.push({ asset: id, at: candle.t, signal: reading.signal, score: reading.score, price: reading.price })
  }
  return stamps
}

const cache = new Map<SignalAssetId, { at: number; stamps: SignalStamp[] }>()
const inflight = new Map<SignalAssetId, Promise<SignalStamp[]>>()

async function loadOne(id: SignalAssetId): Promise<SignalStamp[]> {
  const hit = cache.get(id)
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.stamps
  const pending = inflight.get(id)
  if (pending) return pending
  const job = candlesFor(id)
    .then(candles => {
      const stamps = candles ? stampsFrom(id, candles) : []
      if (stamps.length) cache.set(id, { at: Date.now(), stamps })
      else if (hit && Date.now() - hit.at < STALE_MS) return hit.stamps
      return stamps
    })
    .finally(() => {
      inflight.delete(id)
    })
  inflight.set(id, job)
  return job
}

/** Daily swing history for the requested coins. Base reuses Ether's candles and keeps its own call. */
export async function loadSignalStamps(ids: readonly SignalAssetId[] = SIGNAL_ASSET_IDS): Promise<SignalStamp[]> {
  const unique = [...new Set(ids)]
  const groups = await Promise.all(unique.map(id => loadOne(id)))
  return groups.flat()
}
