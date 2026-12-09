import { AppConfig } from '@/config'
import type { TimeAsset } from '@/lib/time-machine/assets'
import type { CompareResult } from '@/lib/time-machine/calc'
import { formatLongDate } from '@/lib/time-machine/dates'

export const DISCLAIMER = 'Historical and hypothetical. Fees and slippage are ignored. Not financial advice.'

export const LOG_NOTE = 'No account. This page does not write the comparison to an application log.'

export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  const digits = abs >= 1 ? 2 : abs >= 0.01 ? 4 : 6
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: Math.min(2, digits),
    maximumFractionDigits: digits
  })
}

export function formatQty(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 4 : abs >= 0.01 ? 6 : 8
  return value.toLocaleString('en-US', { maximumFractionDigits: digits })
}

export function formatPct(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(1)}%`
}

export function formatAmountParam(amount: number): string {
  const fixed = amount.toFixed(8).replace(/0+$/, '').replace(/\.$/, '')
  return fixed
}

export function resultSentence(input: {
  amountUsd: number
  from: TimeAsset
  to: TimeAsset
  result: CompareResult
}): string {
  const worth = input.result.endDate === input.result.today ? 'today' : `as of ${formatLongDate(input.result.endDate)}`
  return `If you had swapped ${formatUsd(input.amountUsd)} of ${input.from.ticker} into ${input.to.ticker} on ${formatLongDate(input.result.date)}, you'd have ${formatQty(input.result.toQty)} ${input.to.ticker} worth ${formatUsd(input.result.swapUsd)} ${worth}, vs ${formatUsd(input.result.holdUsd)} if you'd held ${input.from.ticker}.`
}

export function shareText(sentence: string, differencePct: number): string {
  return `${sentence} ${formatPct(differencePct)} versus holding. Hypothetical: fees and slippage ignored. Not financial advice.`
}

export function xShareUrl(text: string, pageUrl: string): string {
  const params = new URLSearchParams({ text, url: pageUrl })
  return `https://x.com/intent/tweet?${params.toString()}`
}

/** Changes when the comparison's outcome changes, so X does not reuse an older card. */
export function timeShareStamp(input: { date: string; differencePct: number; swapUsd: number; holdUsd: number }): string {
  const pct = Number.isFinite(input.differencePct) ? String(Math.round(input.differencePct * 10)) : 'na'
  const swap = Number.isFinite(input.swapUsd) ? String(Math.round(input.swapUsd)) : 'na'
  const hold = Number.isFinite(input.holdUsd) ? String(Math.round(input.holdUsd)) : 'na'
  return `${input.date}-p${pct}-s${swap}-h${hold}`
}

export function safeTimeStamp(value: string | null | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}-p-?\d+-s\d+-h\d+$/.test(value)) return null
  return value
}

export function timeSharePage(origin: string, query: string, stamp: string): string {
  const params = new URLSearchParams(query)
  params.set('v', stamp)
  return `${origin}/time-machine?${params.toString()}`
}

export function shareOrigin(host: string | null, proto: string | null): string {
  if (!host) return AppConfig.baseUrl
  const name = host.split(':')[0]?.toLowerCase() ?? ''
  const allowed = name === 'localhost' || name === 'leprechaunswap.io' || name.endsWith('.leprechaunswap.io') || name.endsWith('.vercel.app')
  if (!allowed) return AppConfig.baseUrl
  const scheme = proto === 'http' && (name === 'localhost' || name === '127.0.0.1') ? 'http' : 'https'
  return `${scheme}://${host}`
}

export function resultQuery(input: { amount: string; from: string; to: string; date: string }): string {
  const params = new URLSearchParams()
  params.set('amount', input.amount)
  params.set('from', input.from)
  params.set('to', input.to)
  params.set('date', input.date)
  return params.toString()
}
