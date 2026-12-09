import { getObservatoryGrade, securityScanBadges, securityScanCaption } from '@/lib/security-scans'

function GradeMark({ id }: { id: string }) {
  if (id === 'ssl-labs') {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <rect x="3.25" y="7" width="9.5" height="6.25" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M5.6 7V5.15a2.4 2.4 0 0 1 4.8 0V7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    )
  }
  if (id === 'mozilla-observatory') {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M8 2.2 12.4 3.9v3.5c0 2.7-1.8 4.6-4.4 5.6-2.6-1-4.4-2.9-4.4-5.6V3.9L8 2.2Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M6.1 8.05 7.35 9.3 9.9 6.7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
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

export async function ScanGrades({ caption = true, align = 'start' }: { caption?: boolean; align?: 'start' | 'end' }) {
  const badges = securityScanBadges(await getObservatoryGrade())
  return (
    <div className={align === 'end' ? 'scan-grades scan-grades-end' : 'scan-grades'}>
      {caption ? <p className="scan-grades-note">{securityScanCaption()}</p> : null}
      <ul className="scan-grades-list">
        {badges.map(scan => (
          <li key={scan.id}>
            <a className="scan-grade" href={scan.href} target="_blank" rel="noopener noreferrer" aria-label={scan.name}>
              <GradeMark id={scan.id} />
              <span>{scan.label}</span>
              <span className={scan.pending ? 'scan-grade-score scan-grade-unscored' : 'scan-grade-score'}>{scan.score}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
