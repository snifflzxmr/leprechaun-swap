import { cn } from '@/lib/utils'

// Official Monero mark (public/monero-symbol.svg). Filled keeps the project's orange and charcoal.
// Empty is the same drawing without the white disc, in the surrounding text color, so a score of
// 2 of 5 does not look like five logos.

const TOP =
  'M37.999,1.098C17.622,1.098,1.096,17.622,1.096,38c0,4.073,0.66,7.991,1.879,11.656h11.037V18.607l23.987,23.987l23.987-23.987v31.049h11.037c1.22-3.665,1.88-7.583,1.88-11.656C74.903,17.622,58.378,1.098,37.999,1.098z'
const BOTTOM =
  'M32.484,48.109L22.016,37.641v19.537h-4.002h-4.001H6.466c6.478,10.629,18.178,17.725,31.533,17.725s25.056-7.098,31.533-17.726h-7.547h-7.158h-0.845V37.641L43.514,48.109l-5.515,5.515L32.484,48.109z'

export function MoneroMark({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 76 76" aria-hidden="true" className={cn('size-3.5 shrink-0', className)}>
      {filled ? (
        <>
          <circle fill="#FFFFFF" cx="38" cy="38" r="36.919" />
          <path fill="#F26822" d={TOP} />
          <path fill="#4D4D4D" d={BOTTOM} />
        </>
      ) : (
        <>
          <circle cx="38" cy="38" r="33" fill="none" stroke="currentColor" strokeWidth="3.5" />
          <path fill="currentColor" fillOpacity="0.45" d={TOP} />
          <path fill="currentColor" fillOpacity="0.45" d={BOTTOM} />
        </>
      )}
    </svg>
  )
}
