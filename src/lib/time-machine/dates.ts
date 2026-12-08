const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function utcToday(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10)
}

export function isIsoDate(value: string): boolean {
  const match = DATE_RE.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return date.toISOString().slice(0, 10)
}

export function addMonths(iso: string, months: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  const cursor = new Date(Date.UTC(year, month - 1 + months, 1))
  const last = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate()
  cursor.setUTCDate(Math.min(day, last))
  return cursor.toISOString().slice(0, 10)
}

export function daysBetween(earlier: string, later: string): number {
  const ms = Date.parse(`${later}T00:00:00Z`) - Date.parse(`${earlier}T00:00:00Z`)
  return Math.round(ms / 86_400_000)
}

export function formatLongDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  const name = MONTHS[month - 1]
  if (!name || !isIsoDate(iso)) return iso
  return `${name} ${day}, ${year}`
}

export type DatePreset = {
  id: string
  label: string
  hint: string
  date: string
}

const FUN: { id: string; label: string; hint: string; date: string }[] = [
  { id: 'halving-2024', label: 'Last halving', hint: 'Bitcoin halving, 20 Apr 2024', date: '2024-04-20' },
  { id: 'merge', label: 'ETH merge', hint: 'Ethereum merge, 15 Sep 2022', date: '2022-09-15' },
  { id: 'halving-2020', label: '2020 halving', hint: 'Bitcoin halving, 11 May 2020', date: '2020-05-11' }
]

export function datePresets(today: string): DatePreset[] {
  const rolling: DatePreset[] = [
    { id: '1w', label: '1 week', hint: 'Seven days ago', date: addDays(today, -7) },
    { id: '1m', label: '1 month', hint: 'One calendar month ago', date: addMonths(today, -1) },
    { id: '6m', label: '6 months', hint: 'Six calendar months ago', date: addMonths(today, -6) },
    { id: '1y', label: '1 year', hint: 'One year ago', date: addMonths(today, -12) },
    { id: '4y', label: '4 years', hint: 'Four years ago', date: addMonths(today, -48) }
  ]
  const fun = FUN.filter(preset => preset.date < today).map(preset => ({ ...preset }))
  return [...rolling, ...fun]
}
