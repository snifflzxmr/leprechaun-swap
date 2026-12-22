import { cn } from '@/lib/utils'

export function PsilocybinMushroom({ className }: { className?: string }) {
  return (
    <img
      src="/psilocybin-mushroom.png"
      alt=""
      aria-hidden="true"
      width={256}
      height={256}
      className={cn('shrink-0 object-contain', className)}
    />
  )
}
