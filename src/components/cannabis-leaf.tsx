import { cn } from '@/lib/utils'

export function CannabisLeaf({ className }: { className?: string }) {
  return (
    <img
      src="/cannabis-leaf.png"
      alt=""
      aria-hidden="true"
      width={256}
      height={256}
      className={cn('shrink-0 object-contain', className)}
    />
  )
}
