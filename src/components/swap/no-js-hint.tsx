'use client'

import { useTranslations } from 'next-intl'

// Visible with scripts on. On a .onion host the head script sets data-onion
// before paint, and the stylesheet makes this hint a bordered note.
export function NoJsHint() {
  const t = useTranslations('swap')
  return (
    <p className="nojs-hint">
      <a href="/nojs">{t('noJsHint')}</a>
      <span className="nojs-hint-more"> {t('noJsHintOnion')}</span>
    </p>
  )
}
