'use client'

import { useTranslations } from 'next-intl'
import { Icon } from '@/components/icons'
import { AppConfig } from '@/config'
import { Separator } from '../ui/separator'

export function FooterContent({ className }: { className?: string }) {
  const t = useTranslations('footer')

  return (
    <div className={className}>
      <div className="text-txt-med-contrast flex items-center justify-between gap-4 text-xs">
        <div className="flex h-4 items-center gap-2">
          <a href="/faq">{t('faq')}</a>
          <Separator orientation="vertical" className="h-full" />
          <a href={AppConfig.privacyPolicyLink} rel="noopener noreferrer" target="_blank">
            {t('privacyPolicy')}
          </a>
          <Separator orientation="vertical" className="h-full" />
          <a href={AppConfig.tosLink} rel="noopener noreferrer" target="_blank">
            {t('termsOfUse')}
          </a>
          <Separator orientation="vertical" className="h-full" />
          <div className="flex items-center gap-1">
            <span>{t('builtBy')}</span>
            <Icon name="unstoppable" className="size-3" />
            <a className="underline" href="https://x.com/unstoppablebyhs" rel="noopener noreferrer" target="_blank">
              Unstoppable Wallet
            </a>
          </div>
        </div>
        <div className="flex h-4 items-center gap-2">
          <a className="sr-only" href="/developers">
            {t('developers')}
          </a>
        </div>
      </div>
    </div>
  )
}

export function Footer() {
  return (
    <footer className="bg-body fixed inset-x-0 bottom-0 mx-auto hidden md:block">
      <FooterContent className="container mx-auto border-t p-4" />
    </footer>
  )
}
