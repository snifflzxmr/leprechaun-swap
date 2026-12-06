import { useState, type MouseEvent } from 'react'
import { USwapNumber } from '@tcswap/core'
import { useTranslations } from 'next-intl'
import { Icon } from '@/components/icons'
import { useQuote } from '@/hooks/use-quote'
import { useSwapAssets } from '@/hooks/use-swap'
import { cn } from '@/lib/utils'

export const SwapToggleAssets = () => {
  const t = useTranslations('swap')
  const swapAssets = useSwapAssets()
  const [isFlipped, setIsFlipped] = useState(false)
  const { quote } = useQuote()

  const handleToggle = (event: MouseEvent<HTMLButtonElement>) => {
    const button = event.currentTarget
    button.classList.remove('is-turning')
    void button.offsetWidth
    button.classList.add('is-turning')
    const card = button.closest('.swap-card')
    if (card) {
      card.classList.remove('is-flipping')
      void (card as HTMLElement).offsetWidth
      card.classList.add('is-flipping')
    }
    setIsFlipped(prev => !prev)
    const amount = quote && new USwapNumber(quote.expectedBuyAmount).toSignificant()
    swapAssets(amount)
  }

  return (
    <div className="relative z-10 -my-5 flex items-center justify-center">
      <button
        type="button"
        aria-label={t('switchDirection')}
        onClick={handleToggle}
        className="swap-flip flex size-11 items-center justify-center rounded-full"
      >
        <Icon viewBox="0 0 20 20" name="arrow-up-down" className={cn('size-5 transition-transform duration-300', isFlipped && 'rotate-180')} />
      </button>
    </div>
  )
}
