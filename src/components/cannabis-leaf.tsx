import { CANNABIS_LEAF_PATH } from '@/lib/cannabis-leaf'
import { cn } from '@/lib/utils'

export function CannabisLeaf({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn('shrink-0', className)}>
      <path fill="currentColor" d={CANNABIS_LEAF_PATH} />
    </svg>
  )
}
