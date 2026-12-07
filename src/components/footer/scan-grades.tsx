import { SECURITY_SCANS, securityScanCaption } from '@/lib/security-scans'

function GradeMark({ id }: { id: (typeof SECURITY_SCANS.grades)[number]['id'] }) {
  if (id === 'ssl-labs') {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <rect x="3.25" y="7" width="9.5" height="6.25" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M5.6 7V5.15a2.4 2.4 0 0 1 4.8 0V7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2.25" y="2.75" width="11.5" height="10.5" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M4.6 6.2h6.8M4.6 8.6h4.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

export function ScanGrades({ caption = true, align = 'start' }: { caption?: boolean; align?: 'start' | 'end' }) {
  return (
    <div className={align === 'end' ? 'scan-grades scan-grades-end' : 'scan-grades'}>
      {caption ? <p className="scan-grades-note">{securityScanCaption()}</p> : null}
      <ul className="scan-grades-list">
        {SECURITY_SCANS.grades.map(scan => (
          <li key={scan.id}>
            <a className="scan-grade" href={scan.href} target="_blank" rel="noopener noreferrer">
              <GradeMark id={scan.id} />
              <span>{scan.label}</span>
              <span className="scan-grade-score">{scan.grade}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
