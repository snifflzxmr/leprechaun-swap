import { findTimeAsset, type TimeAsset } from '@/lib/time-machine/assets'
import { isIsoDate } from '@/lib/time-machine/dates'

export type RawQuery = {
  amount: string
  from: string
  to: string
  date: string
}

export type ParsedQuery = {
  amountUsd: number
  date: string
  from: TimeAsset
  to: TimeAsset
}

export type QueryFailure =
  | { code: 'bad_amount' }
  | { code: 'bad_date' }
  | { code: 'not_past'; today: string }
  | { code: 'same_asset' }
  | { code: 'unknown_asset'; side: 'from' | 'to'; ticker: string }

const AMOUNT_RE = /^\d{1,12}(\.\d{1,8})?$/

export function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

export function rawFromSearch(search: { get(name: string): string | null } | Record<string, string | string[] | undefined>): RawQuery | null {
  const read = (name: string) => {
    if (typeof (search as { get?: unknown }).get === 'function') return (search as { get(name: string): string | null }).get(name)
    return firstParam((search as Record<string, string | string[] | undefined>)[name])
  }
  const amount = read('amount')
  const from = read('from')
  const to = read('to')
  const date = read('date')
  if (amount === null && from === null && to === null && date === null) return null
  return {
    amount: (amount ?? '').trim(),
    from: (from ?? '').trim().toUpperCase(),
    to: (to ?? '').trim().toUpperCase(),
    date: (date ?? '').trim()
  }
}

export function parseAmountUsd(raw: string): number | null {
  const trimmed = raw.trim().replace(/[$,\s]/g, '')
  if (!AMOUNT_RE.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value <= 0 || value > 1_000_000_000) return null
  return value
}

export function parseQuery(raw: RawQuery, today: string): ParsedQuery | QueryFailure {
  const amountUsd = parseAmountUsd(raw.amount)
  if (amountUsd === null) return { code: 'bad_amount' }
  const from = findTimeAsset(raw.from)
  if (!from) return { code: 'unknown_asset', side: 'from', ticker: raw.from }
  const to = findTimeAsset(raw.to)
  if (!to) return { code: 'unknown_asset', side: 'to', ticker: raw.to }
  if (from.ticker === to.ticker) return { code: 'same_asset' }
  if (!isIsoDate(raw.date)) return { code: 'bad_date' }
  if (raw.date >= today) return { code: 'not_past', today }
  return { amountUsd, date: raw.date, from, to }
}
