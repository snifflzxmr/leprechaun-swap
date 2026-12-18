// Share-card stamps and the small helpers the browser poller can import
// without pulling THORNode or the swap SDK into the client bundle.

export type StageState = 'done' | 'current' | 'waiting' | 'unknown'
export type CardTheme = 'forest' | 'plasma'

const STAMP =
  /^(?:unavailable|live|(?:nodes|vote|vault|scan|pool)(?:\.(?:nodes|vote|vault|scan|pool)){0,4}-(?:nodes|vote|vault|scan|pool|halted|flag|waiting))$/

export function stageStateLabel(state: StageState): string {
  if (state === 'done') return 'Done'
  if (state === 'current') return 'Now'
  if (state === 'waiting') return 'Waiting'
  return 'Not checked'
}

export function safeLaunchStamp(value: string | null | undefined): string | null {
  if (!value || !STAMP.test(value)) return null
  return value
}

export function launchShareUrl(origin: string, stamp: string): string {
  const base = origin.replace(/\/$/, '')
  const safe = safeLaunchStamp(stamp)
  if (!safe) return `${base}/monero`
  return `${base}/monero?${new URLSearchParams({ s: safe }).toString()}`
}

export function launchCardPath(origin: string, stamp: string, theme: CardTheme = 'forest'): string {
  const params = new URLSearchParams({ theme, v: safeLaunchStamp(stamp) ?? 'unavailable' })
  return `${origin.replace(/\/$/, '')}/monero/card?${params.toString()}`
}

export function parseCardTheme(value: string | null | undefined): CardTheme {
  return value === 'plasma' ? 'plasma' : 'forest'
}

export function launchShareText(
  report: { headline: string; lede: string; daysLabel: string; daysNote: string },
  pageUrl: string
): string {
  return [report.headline, report.lede, report.daysLabel, report.daysNote, pageUrl].join('\n')
}

export function launchIntentUrl(text: string): string {
  const url = new URL('https://x.com/intent/post')
  url.searchParams.set('text', text)
  return url.toString()
}
