import { cn } from '@/lib/utils'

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
