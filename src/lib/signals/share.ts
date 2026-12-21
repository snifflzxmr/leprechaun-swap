import type { SignalAssetId } from '@/lib/signals/asset'
import { signalAsset } from '@/lib/signals/asset'
import type { Currency, RiskId, TimeframeId } from '@/lib/signals/profiles'
import { currencyLabel } from '@/lib/signals/profiles'
import type { SignalSide } from '@/lib/signals/types'

export type ShareView = {
  signal: SignalSide
  score: number
  confidence: number
  regime: string
  priceLabel: string
  change24h: string
  reasons: { label: string; detail: string }[]
  source: string
  stale: boolean
  asOf: string
  currency: Currency
  risk: RiskId
  timeframe: TimeframeId
  riskLabel: string
  timeframeLabel: string
  stamp: string
  /** Omitted means Monero, so older callers keep the XMR share text. */
  asset?: SignalAssetId
  /** Close path drawn on the share card. Omitted on older callers. */
  spark?: number[]
  changeUp?: boolean | null
  price?: number
}

export function sparkBars(values: number[], count = 42): number[] {
  const clean = values.filter(value => Number.isFinite(value) && value > 0)
  if (clean.length < 2) return []
  if (clean.length <= count) return clean
  const out: number[] = []
  const step = (clean.length - 1) / (count - 1)
  for (let i = 0; i < count; i++) out.push(clean[Math.round(i * step)]!)
  return out
}

/** Snapshot id shared by the page query (`c`) and the card image (`v`). */
export function cardStamp(signal: string, score: number, price: number): string {
  const scoreBit = Number.isFinite(score) ? String(Math.round(score)) : 'na'
  const priceBit = Number.isFinite(price) ? String(Math.round(price * 100)) : 'na'
  return `${signal}-${scoreBit}-${priceBit}`
}

const STAMP_RE = /^(BUY|SELL|HOLD|NONE)-(-?\d+|na)-(\d+|na)$/

export function safeShareStamp(value: string | null | undefined): string | null {
  if (!value || !STAMP_RE.test(value)) return null
  return value
}

/** A URL X has not cached. The bare page address stays out of share text. */
export function sharePageUrl(origin: string, stamp: string, asset: SignalAssetId = 'xmr'): string {
  return `${origin}${signalAsset(asset).pagePath}?${new URLSearchParams({ c: stamp }).toString()}`
}

export function xPostText(view: Pick<ShareView, 'signal' | 'score' | 'regime' | 'priceLabel' | 'change24h' | 'asset'>, pageUrl: string): string {
  const ticker = signalAsset(view.asset ?? 'xmr').ticker
  return [`${ticker} signal: ${view.signal}`, `Score ${Math.round(view.score)} · ${view.regime}`, `${view.priceLabel} · 24h ${view.change24h}`, 'Educational, not financial advice.', pageUrl].join('\n')
}

export function shareLines(view: ShareView, pageUrl: string): string[] {
  const asset = signalAsset(view.asset ?? 'xmr')
  const reasons = view.reasons.slice(0, 3).map(reason => `- ${reason.label}. ${reason.detail}`)
  return [
    `${asset.ticker} signal: ${view.signal}`,
    `Score: ${Math.round(view.score)} (scale -100 to +100)`,
    `Regime: ${view.regime}`,
    `Confidence: ${Math.round(view.confidence)}%`,
    `Price: ${view.priceLabel}`,
    `24h: ${view.change24h}`,
    `Setting: ${view.riskLabel}, ${view.timeframeLabel}, ${currencyLabel(view.currency)}`,
    view.stale ? `Data: stale, ${view.source}, ${view.asOf}` : `Data: ${view.source}, ${view.asOf}`,
    'Why:',
    ...reasons,
    'Educational only. Not financial advice. Not a promise that the price will rise or fall.',
    asset.shareCannot,
    pageUrl
  ]
}
