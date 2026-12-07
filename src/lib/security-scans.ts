// Public scan grades shown in the footer. Update the grade and the checked
// date here; the caption is built from this date so the two cannot drift.
// These are scanner results, not a review by this project.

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

export function securityScanCaption(checked: string = SECURITY_SCANS.checked) {
  return `Independent scans · checked ${checked} · click to verify live`
}
