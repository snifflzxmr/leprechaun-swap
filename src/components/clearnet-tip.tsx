'use client'

import { useTranslations } from 'next-intl'
import { useOnionDialog } from '@/components/onion-site'

export function ClearnetTip() {
  const t = useTranslations('tor')
  const openDialog = useOnionDialog(state => state.openDialog)

  return (
    <p className="clearnet-tip text-txt-label-small mt-3 text-center text-xs leading-relaxed">
      {t('tip')}{' '}
      <button type="button" className="text-txt-high-contrast underline underline-offset-2" onClick={openDialog}>
        {t('tipAction')}
      </button>
    </p>
  )
}
