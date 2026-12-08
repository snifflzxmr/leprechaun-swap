import { ema } from '@/lib/signals/indicators'
import type { Currency } from '@/lib/signals/profiles'
import { formatPrice } from '@/lib/signals/format'
import type { SignalLevels } from '@/lib/signals/types'

type Point = { x: number; y: number }

function pathOf(points: Array<Point | null>): string {
  let started = false
  let d = ''
  for (const point of points) {
    if (!point) {
      started = false
      continue
    }
    d += `${started ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)} `
    started = true
  }
  return d.trim()
}

export function SignalChart({
  closes,
  currency,
  fastPeriod,
  slowPeriod,
  levels,
  sell
}: {
  closes: number[]
  currency: Currency
  fastPeriod: number
  slowPeriod: number
  levels: SignalLevels
  sell: boolean
}) {
  if (closes.length < 2) {
    return <p className="text-txt-med-contrast text-sm">Not enough prices to draw a chart.</p>
  }
  const width = 800
  const height = 320
  const pad = 28
  const last = closes[closes.length - 1] ?? 0
  const low = Math.min(...closes)
  const high = Math.max(...closes)
  const padY = (high - low) * 0.08 || last * 0.02
  const min = low - padY
  const max = high + padY
  const span = max - min || 1
  const xAt = (index: number) => pad + (index * (width - pad * 2)) / (closes.length - 1)
  const yAt = (value: number) => height - pad - ((value - min) / span) * (height - pad * 2)
  const pricePath = closes.map((value, index) => ({ x: xAt(index), y: yAt(value) }))
  const fast = ema(closes, Math.min(fastPeriod, closes.length))
  const slow = ema(closes, Math.min(slowPeriod, closes.length))
  const toPoints = (series: Array<number | null>) => series.map((value, index) => (value === null ? null : { x: xAt(index), y: yAt(value) }))

  const bands: { label: string; value: number; color: string }[] = sell
    ? [
        { label: 'Stop', value: levels.stop, color: 'var(--lucian)' },
        { label: 'Target', value: levels.tp2, color: 'var(--green-contrast)' }
      ]
    : [
        { label: 'Stop', value: levels.stop, color: 'var(--lucian)' },
        { label: 'Entry', value: levels.entry1, color: 'var(--eyebrow)' },
        { label: 'Target', value: levels.tp2, color: 'var(--green-contrast)' }
      ]

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Price path from ${formatPrice(low, currency)} to ${formatPrice(high, currency)}. Last ${formatPrice(last, currency)}.`} className="h-56 w-full sm:h-80">
      {[0, 1, 2, 3].map(row => {
        const y = pad + (row * (height - pad * 2)) / 3
        return <line key={row} x1={pad} y1={y} x2={width - pad} y2={y} stroke="var(--hairline)" strokeWidth="1" />
      })}
      <path d={pathOf(toPoints(slow))} fill="none" stroke="var(--ink-muted)" strokeWidth="1.5" />
      <path d={pathOf(toPoints(fast))} fill="none" stroke="var(--green-contrast)" strokeWidth="1.75" />
      <path d={pathOf(pricePath)} fill="none" stroke="var(--eyebrow)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {bands.map(band => {
        if (!Number.isFinite(band.value) || band.value < min || band.value > max) return null
        const y = yAt(band.value)
        return (
          <g key={band.label}>
            <line x1={pad} y1={y} x2={width - pad} y2={y} stroke={band.color} strokeDasharray="6 6" strokeWidth="1.25" />
            <text x={width - pad} y={y - 6} textAnchor="end" fill={band.color} fontSize="12">
              {band.label} {formatPrice(band.value, currency)}
            </text>
          </g>
        )
      })}
      <circle cx={xAt(closes.length - 1)} cy={yAt(last)} r="4.5" fill="var(--eyebrow)" />
    </svg>
  )
}
