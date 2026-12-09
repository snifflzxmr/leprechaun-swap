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

/** A URL X has not cached. The bare /signals address stays out of share text. */
export function sharePageUrl(origin: string, stamp: string): string {
  return `${origin}/signals?${new URLSearchParams({ c: stamp }).toString()}`
}

export function xPostText(view: Pick<ShareView, 'signal' | 'score' | 'regime' | 'priceLabel' | 'change24h'>, pageUrl: string): string {
  return [`XMR signal: ${view.signal}`, `Score ${Math.round(view.score)} · ${view.regime}`, `${view.priceLabel} · 24h ${view.change24h}`, 'Educational, not financial advice.', pageUrl].join('\n')
}

export function shareLines(view: ShareView, pageUrl: string): string[] {
  const reasons = view.reasons.slice(0, 3).map(reason => `- ${reason.label}. ${reason.detail}`)
  return [
    `XMR signal: ${view.signal}`,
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
    'Leprechaun Swap cannot swap XMR.',
    pageUrl
  ]
}
