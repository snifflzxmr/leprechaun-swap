import type { Currency } from '@/lib/signals/profiles'

const SYMBOLS: Record<Currency, string> = {
  usd: '$',
  eur: '€',
  gbp: '£',
  btc: '₿'
}

export function formatPrice(value: number | null | undefined, currency: Currency, digits?: number): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  if (currency === 'btc') return `₿${value.toFixed(digits ?? 8)}`
  const places = digits ?? (value >= 1000 ? 0 : 2)
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: places,
    maximumFractionDigits: places
  })
  return `${SYMBOLS[currency]}${formatted}`
}

export function formatPercent(value: number | null | undefined, digits = 2): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(digits)}%`
}

export function formatCompact(value: number | null | undefined, currency: Currency): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  if (currency === 'btc') return formatPrice(value, currency, 2)
  const abs = Math.abs(value)
  if (abs >= 1e12) return `${SYMBOLS[currency]}${(value / 1e12).toFixed(2)}t`
  if (abs >= 1e9) return `${SYMBOLS[currency]}${(value / 1e9).toFixed(2)}b`
  if (abs >= 1e6) return `${SYMBOLS[currency]}${(value / 1e6).toFixed(2)}m`
  if (abs >= 1e3) return `${SYMBOLS[currency]}${(value / 1e3).toFixed(1)}k`
  return formatPrice(value, currency, 0)
}

export function formatUtc(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—'
  return `${new Date(ms).toISOString().replace('T', ' ').slice(0, 16)} UTC`
}

export function formatDay(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—'
  return new Date(ms).toISOString().slice(0, 10)
}
