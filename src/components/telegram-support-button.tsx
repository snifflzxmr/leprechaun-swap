'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Icon } from '@/components/icons'
import { AppConfig } from '@/config'
import { cn } from '@/lib/utils'

type SupportTone = 'header' | 'dock' | 'inline' | 'footer' | 'menu'

// The swap card fills the viewport on a phone, so the floating pill stays off
// those routes. The header pill (wide) and the in-flow pill (narrow) cover them.
function hidesDock(path: string) {
  if (path === '/widget' || path.startsWith('/widget/')) return true
  if (path === '/') return true
  const [segment] = path.split('/').filter(Boolean)
  return segment !== undefined && /^sell-.+-buy-.+$/.test(segment) && path.split('/').filter(Boolean).length === 1
}

export function TelegramSupportButton({ tone }: { tone: SupportTone }) {
  const t = useTranslations('footer')
  const compact = tone === 'header' || tone === 'dock' || tone === 'footer'
  const label = compact ? t('support') : t('telegramSupport')

  return (
    <a
      href={AppConfig.telegramLink}
      target="_blank"
      rel="noopener noreferrer"
      className={cn('support-btn', `support-btn-${tone}`)}
      aria-label={t('telegramSupport')}
    >
      <span className="support-btn-mark" aria-hidden="true">
        <Icon name="telegram" />
      </span>
      <span className="support-btn-label">{label}</span>
    </a>
  )
}

export function TelegramSupportDock() {
  const path = usePathname() || '/'
  const show = !hidesDock(path)

  useEffect(() => {
    if (!show) return
    document.documentElement.setAttribute('data-support-dock', '')
    return () => document.documentElement.removeAttribute('data-support-dock')
  }, [show])

  if (!show) return null

  return (
    <div className="support-dock">
      <TelegramSupportButton tone="dock" />
    </div>
  )
}
