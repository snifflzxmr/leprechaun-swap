// Referral links: `/?ref=<code>`. The code is kept for this tab only and
// attached to quote requests. It is not written to localStorage, and opening
// the link does not send a visit counter.

const STORAGE_KEY = 'tc:referral'
const QUERY_PARAM = 'ref'

// Kept in sync with normalizeReferralCode() in tcswap-server.
const CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{1,31}$/

function normalizeCode(raw: string | null | undefined): string | null {
  if (!raw) return null
  const code = raw.trim().toLowerCase()
  return CODE_PATTERN.test(code) ? code : null
}

function read(): string | null {
  try {
    return normalizeCode(window.sessionStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
}

function write(code: string): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, code)
  } catch {
    // Private mode or storage disabled — the code still applies if the caller holds it.
  }
}

/**
 * The referral code for this tab, or null. Safe to call during render and on the server.
 */
export function getReferralCode(): string | null {
  if (typeof window === 'undefined') return null
  return read()
}

/** Header to merge into a quote request; empty when there is nothing to attribute. */
export function referralHeaders(): Record<string, string> {
  const code = getReferralCode()
  return code ? { 'x-referral-code': code } : {}
}

/**
 * Reads `?ref=` off the current URL, stores it for this tab, and removes it
 * from the address bar so a later navigation does not keep it in the URL.
 */
export function captureReferral(): void {
  if (typeof window === 'undefined') return

  const url = new URL(window.location.href)
  const code = normalizeCode(url.searchParams.get(QUERY_PARAM))
  if (code) write(code)
  if (!url.searchParams.has(QUERY_PARAM)) return

  url.searchParams.delete(QUERY_PARAM)
  const next = url.pathname + url.search + url.hash
  window.history.replaceState(window.history.state, '', next)
}
