import type { Currency } from '@/lib/signals/profiles'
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
  riskLabel: string
  timeframeLabel: string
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
