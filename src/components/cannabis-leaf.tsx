import { cn } from '@/lib/utils'

// One serrated leaflet, tip at the top, base at the origin. Rotated copies
// make the 7-blade mark. Tiny sizes keep the silhouette; serrations read
// from about 16px up.
const LEAFLET =
  'M0 0 C-1.1 -3.4 -2.6 -6.2 -2.2 -9.4 L-3.5 -10.2 L-2.1 -12.4 L-3.6 -13.3 L-2 -15.6 L-3.3 -16.6 L-1.6 -18.8 L-2.6 -19.8 L-0.7 -22.1 L0 -24.6 L0.7 -22.1 L2.6 -19.8 L1.6 -18.8 L3.3 -16.6 L2 -15.6 L3.6 -13.3 L2.1 -12.4 L3.5 -10.2 L2.2 -9.4 C2.6 -6.2 1.1 -3.4 0 0 Z'

const BLADES: { rotate: number; scale: number }[] = [
  { rotate: 0, scale: 1 },
  { rotate: -32, scale: 0.9 },
  { rotate: 32, scale: 0.9 },
  { rotate: -64, scale: 0.78 },
  { rotate: 64, scale: 0.78 },
  { rotate: -98, scale: 0.58 },
  { rotate: 98, scale: 0.58 }
]

export function CannabisLeaf({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn('shrink-0', className)}>
      <g fill="currentColor" transform="translate(32 40)">
        {BLADES.map(blade => (
          <path key={blade.rotate} d={LEAFLET} transform={`rotate(${blade.rotate}) scale(${blade.scale})`} />
        ))}
        <rect x="-1.15" y="0" width="2.3" height="16" rx="1.15" />
      </g>
    </svg>
  )
}
