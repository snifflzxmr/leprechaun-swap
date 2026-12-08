import { chartLayout, type PathPoint } from '@/lib/time-machine/calc'
import { formatUsd } from '@/lib/time-machine/format'

export function TimeChart({ points, fromTicker, toTicker }: { points: PathPoint[]; fromTicker: string; toTicker: string }) {
  const layout = chartLayout(points)
  if (!layout) return <p className="text-txt-med-contrast text-sm">Not enough overlapping days to draw both paths.</p>
  const first = points[0]
  const last = points[points.length - 1]
  const label = `Holding ${fromTicker} goes from ${formatUsd(first.holdUsd)} to ${formatUsd(last.holdUsd)}. Swapping into ${toTicker} goes from ${formatUsd(first.swapUsd)} to ${formatUsd(last.swapUsd)}.`
  const rows = [0, 1, 2, 3]
  return (
    <figure className="mt-4">
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label={label} className="h-52 w-full sm:h-72">
        {rows.map(row => {
          const y = 28 + (row * (layout.height - 56)) / 3
          return <line key={row} x1={28} y1={y} x2={layout.width - 28} y2={y} stroke="var(--hairline)" strokeWidth="1" />
        })}
        <path d={layout.holdPath} fill="none" stroke="var(--ink-muted)" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
        <path d={layout.swapPath} fill="none" stroke="var(--eyebrow)" strokeWidth="2.75" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <figcaption className="text-txt-med-contrast mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-0.5 w-6 bg-[var(--ink-muted)]" />
          Hold {fromTicker}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-0.5 w-6 bg-[var(--eyebrow)]" />
          Swap into {toTicker}
        </span>
        <span>Days with no price are breaks, not guesses.</span>
      </figcaption>
    </figure>
  )
}
