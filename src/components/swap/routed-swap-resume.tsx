'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { GenericButton } from '@/components/generic-button'
import { useDialog } from '@/components/global-dialog'
import { isRoutedSessionActive, loadRoutedSession, type RoutedSession } from '@/lib/routed-session'

export function RoutedSwapResume() {
  const t = useTranslations('swap')
  const { openDialog } = useDialog()
  const [session, setSession] = useState<RoutedSession | undefined>()

  useEffect(() => {
    const sync = () => setSession(loadRoutedSession())
    sync()
    window.addEventListener('storage', sync)
    window.addEventListener('ls-routed-swap', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('ls-routed-swap', sync)
    }
  }, [])

  if (!isRoutedSessionActive(session)) return null

  return (
    <div className="mt-3 rounded-2xl border border-[var(--gold-line)] p-3">
      <p className="text-txt-high-contrast text-sm font-semibold">{t('routed.resumeTitle')}</p>
      <p className="text-txt-label-small mt-1 text-xs leading-relaxed">
        {session.pathTickers?.length
          ? t('routed.resumePath', { path: session.pathTickers.join(' → ') })
          : t('routed.resumeBody', {
              from: session.sellTicker,
              bridge: session.bridgeTicker,
              to: session.buyTicker
            })}
      </p>
      <GenericButton
        colorType="3"
        size="medium"
        className="mt-3 w-full"
        onClick={() => {
          void import('@/components/swap/routed-swap-dialog').then(({ RoutedSwapDialog }) => {
            openDialog(RoutedSwapDialog, { resume: true })
          })
        }}
      >
        {t('routed.resumeAction')}
      </GenericButton>
    </div>
  )
}
