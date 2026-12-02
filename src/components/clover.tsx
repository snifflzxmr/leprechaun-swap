import { cn } from '@/lib/utils'

// Obcordate leaflet, notch at the outer tip, base at the crown. Drawn pointing up.
const LEAF =
  'M32 35.5 C27 29 17.5 26.5 14 19.5 C10.5 12.5 16 4.8 24.2 6.2 C27.6 6.8 30.2 11.2 32 16.2 C33.8 11.2 36.4 6.8 39.8 6.2 C48 4.8 53.5 12.5 50 19.5 C46.5 26.5 37 29 32 35.5 Z'

// Illustrated four-leaf clover for the how-it-works cards. public/clover.png is a
// flat green mark with a white stroke and no veins or stem, so it reads as a
// sticker on a dark card. This drawing has its own greens and a transparent
// background, so it stays crisp on both themes.
export function FeatureClover({ className, id }: { className?: string; id: string }) {
  const leaf = `${id}-leaf`
  const stem = `${id}-stem`

  return (
    <svg viewBox="0 0 64 72" aria-hidden="true" className={cn('shrink-0', className)}>
      <defs>
        <linearGradient id={leaf} gradientUnits="userSpaceOnUse" x1="32" y1="4" x2="32" y2="36">
          <stop offset="0" stopColor="#d7f58a" />
          <stop offset="0.18" stopColor="#8ed454" />
          <stop offset="0.55" stopColor="#3d9a36" />
          <stop offset="1" stopColor="#1a6428" />
        </linearGradient>
        <linearGradient id={stem} gradientUnits="userSpaceOnUse" x1="31" y1="38" x2="52" y2="70">
          <stop offset="0" stopColor="#4ea246" />
          <stop offset="0.4" stopColor="#2d7432" />
          <stop offset="1" stopColor="#123c18" />
        </linearGradient>
      </defs>
      <path d="M33.2 40 C34.4 52 41 60 50.5 69" fill="none" stroke={`url(#${stem})`} strokeWidth="2.7" strokeLinecap="round" />
      <path d="M34.4 42 C35.2 52 41 59 49.2 67" fill="none" stroke="#b6e57a" strokeWidth="0.85" strokeLinecap="round" opacity="0.7" />
      {[0, 90, 180, 270].map(deg => (
        <g key={deg} transform={`rotate(${deg} 32 34)`}>
          <path d={LEAF} fill={`url(#${leaf})`} stroke="#12481e" strokeOpacity="0.55" strokeWidth="0.55" />
          <path d="M32 32.5 C32 25 32.2 18 32 12.2" fill="none" stroke="#f3ffc4" strokeWidth="1.5" strokeLinecap="round" opacity="0.82" />
          <path d="M32 23.5 C28.2 19.6 25 16.6 22.2 14" fill="none" stroke="#e7f7ae" strokeWidth="0.9" strokeLinecap="round" opacity="0.6" />
          <path d="M32 23.5 C35.8 19.6 39 16.6 41.8 14" fill="none" stroke="#e7f7ae" strokeWidth="0.9" strokeLinecap="round" opacity="0.6" />
          <ellipse cx="24" cy="13.2" rx="5.4" ry="2.5" fill="#fff" opacity="0.34" transform="rotate(-30 24 13.2)" />
        </g>
      ))}
      <circle cx="32" cy="34" r="2.15" fill="#12481c" />
      <circle cx="31.3" cy="33.3" r="0.75" fill="#e4f7a2" />
    </svg>
  )
}

// Four-leaf mark for the small flourishes. currentColor so it follows the text.
export function Clover({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn('shrink-0', className)}>
      <g fill="currentColor">
        <circle cx="8" cy="4.25" r="2.7" />
        <circle cx="4.25" cy="8" r="2.7" />
        <circle cx="11.75" cy="8" r="2.7" />
        <circle cx="8" cy="11.75" r="2.7" />
        <rect x="7.25" y="8" width="1.5" height="6.5" rx="0.75" />
      </g>
    </svg>
  )
}
