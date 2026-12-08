import { useTranslations } from 'next-intl'
import { Icon } from '@/components/icons'
import { translateError } from '@/lib/errors'

export const SwapError = ({ error }: { error: Error }) => {
  const t = useTranslations('swap')
  return (
    <div className="text-sm">
      <div className="text-lucian flex items-center gap-2">
        <Icon name="warning" className="size-4 shrink-0" />
        {translateError(error.message || t('error.unknown'))}
      </div>
      <a href="/rescue" className="text-txt-med-contrast mt-1 inline-block text-xs underline underline-offset-2">
        {t('error.rescueLink')}
      </a>
    </div>
  )
}
