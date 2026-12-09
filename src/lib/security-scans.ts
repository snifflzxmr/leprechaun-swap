// Public scan grades shown in the footer and on the no-JavaScript pages.
// Security Headers and SSL Labs are a checked snapshot: update the letter and
// the date together. Mozilla Observatory is not part of that snapshot. Its
// letter is read from Mozilla's public analyze API so a later rescan cannot
// leave a stale grade on the page. A failed read shows "view scan" and is not
// kept as a letter.
//
// The read runs on this server. The browser is not given the API URL, so the
// page makes no third-party request and the visitor's IP, cookie, and user
// agent are not forwarded. The result stays in memory for about a day. Fetch
// itself is `no-store`: a second framework cache would keep the body after
// this window and could stretch a letter past a day. A miss is remembered
// for a short time so an outage does not become one request per page view.

export const SECURITY_SCANS = {
  checked: 'Dec 2026',
  grades: [
    {
      id: 'security-headers',
      label: 'Security Headers',
      grade: 'A+',
      href: 'https://securityheaders.com/?q=https://www.leprechaunswap.io'
    },
    {
      id: 'ssl-labs',
      label: 'SSL Labs',
      grade: 'A+',
      href: 'https://www.ssllabs.com/ssltest/analyze.html?d=www.leprechaunswap.io'
    }
  ]
} as const

export const OBSERVATORY_HOST = 'www.leprechaunswap.io'
export const OBSERVATORY_API_HOST = 'observatory-api.mdn.mozilla.net'
export const OBSERVATORY_LABEL = 'Mozilla Observatory'
export const OBSERVATORY_KIND = 'security headers scan'
export const OBSERVATORY_FALLBACK = 'view scan'
export const OBSERVATORY_HREF = `https://developer.mozilla.org/en-US/observatory/analyze?host=${OBSERVATORY_HOST}`

// The analyze URL is built with the URL parser and kept only when the host is
// exactly Mozilla's API host. A suffix, a prefix, or a userinfo trick does not
// pass. GET only — POST /api/v2/scan would start a new scan.
export function isObservatoryAnalyzeUrl(value: string): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  return (
    url.protocol === 'https:' &&
    url.hostname === OBSERVATORY_API_HOST &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    url.pathname === '/api/v2/analyze' &&
    url.searchParams.get('host') === OBSERVATORY_HOST
  )
}

function observatoryAnalyzeUrl(): string | null {
  const url = new URL(`https://${OBSERVATORY_API_HOST}/api/v2/analyze`)
  url.searchParams.set('host', OBSERVATORY_HOST)
  return isObservatoryAnalyzeUrl(url.href) ? url.href : null
}

export const OBSERVATORY_API = observatoryAnalyzeUrl() ?? ''

export const OBSERVATORY_CACHE_MS = 24 * 60 * 60 * 1000
const OBSERVATORY_MISS_MS = 15 * 60 * 1000

const OBSERVATORY_GRADES = new Set(['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'F'])

export function securityScanCaption(checked: string = SECURITY_SCANS.checked) {
  return `Independent scans · checked ${checked} · Observatory is a live security headers scan`
}

export function isObservatoryGrade(value: string): boolean {
  return OBSERVATORY_GRADES.has(value)
}

function letterGrade(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const grade = value.trim().toUpperCase()
  return OBSERVATORY_GRADES.has(grade) ? grade : null
}

function scanFailed(error: unknown): boolean {
  if (error == null) return false
  if (typeof error === 'string') return error.trim().length > 0
  return true
}

// `scan` is the latest result. `history` on the same payload can be older
// (this host's history has carried a B+ beside a later A+), so it is used
// only when the API omits `scan`.
export function observatoryGrade(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const record = body as { scan?: unknown; grade?: unknown; history?: unknown }
  if (record.scan && typeof record.scan === 'object') {
    const scan = record.scan as { grade?: unknown; error?: unknown }
    if (scanFailed(scan.error)) return null
    return letterGrade(scan.grade)
  }
  const direct = letterGrade(record.grade)
  if (direct) return direct
  if (!Array.isArray(record.history)) return null
  let best: { at: number; grade: string } | null = null
  for (const item of record.history) {
    if (!item || typeof item !== 'object') continue
    const row = item as { grade?: unknown; scanned_at?: unknown; error?: unknown }
    if (scanFailed(row.error)) continue
    const grade = letterGrade(row.grade)
    const at = typeof row.scanned_at === 'string' ? Date.parse(row.scanned_at) : NaN
    if (!grade || !Number.isFinite(at)) continue
    if (!best || at >= best.at) best = { at, grade }
  }
  return best?.grade ?? null
}

export type ScanBadge = {
  id: string
  label: string
  href: string
  score: string
  name: string
  pending: boolean
}

export function securityScanBadges(grade: string | null): ScanBadge[] {
  const shown = grade && isObservatoryGrade(grade) ? grade : null
  const score = shown ?? OBSERVATORY_FALLBACK
  const pending = shown == null
  return [
    ...SECURITY_SCANS.grades.map(scan => ({
      id: scan.id,
      label: scan.label,
      href: scan.href,
      score: scan.grade,
      name: `${scan.label} ${scan.grade}`,
      pending: false
    })),
    {
      id: 'mozilla-observatory',
      label: OBSERVATORY_LABEL,
      href: OBSERVATORY_HREF,
      score,
      name: pending ? `${OBSERVATORY_LABEL} ${OBSERVATORY_KIND}, ${score}` : `${OBSERVATORY_LABEL} ${OBSERVATORY_KIND}, grade ${score}`,
      pending
    }
  ]
}

type CacheEntry = { grade: string | null; expires: number }
let entry: CacheEntry | null = null
let inflight: Promise<string | null> | null = null

export function resetObservatoryGradeCache() {
  entry = null
  inflight = null
}

export function cachedObservatoryGrade(now = Date.now()): string | null {
  if (!entry || now >= entry.expires) return null
  return entry.grade
}

async function requestObservatoryGrade(fetchImpl: typeof fetch): Promise<string | null> {
  const target = observatoryAnalyzeUrl()
  if (!target) return null
  try {
    const response = await fetchImpl(target, {
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/observatory' },
      referrerPolicy: 'no-referrer',
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(4000)
    })
    if (!response.ok) return null
    // redirect:manual should stop a 3xx, but a client that followed one still
    // reports the final URL. An empty url is a stand-in that never went to the network.
    if (response.url && !isObservatoryAnalyzeUrl(response.url)) return null
    return observatoryGrade(await response.json())
  } catch {
    return null
  }
}

export async function getObservatoryGrade(options?: { now?: number; fetch?: typeof fetch }): Promise<string | null> {
  const now = options?.now ?? Date.now()
  if (entry && now < entry.expires) return entry.grade
  if (!inflight) {
    const fetchImpl = options?.fetch ?? fetch
    inflight = requestObservatoryGrade(fetchImpl)
      .then(grade => {
        entry = { grade, expires: now + (grade ? OBSERVATORY_CACHE_MS : OBSERVATORY_MISS_MS) }
        return grade
      })
      .catch(() => {
        entry = { grade: null, expires: now + OBSERVATORY_MISS_MS }
        return null
      })
      .finally(() => {
        inflight = null
      })
  }
  return inflight
}
